import { COOKIE_NAME } from "@shared/const";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { EVENT_TYPES, collectionIsOpen, slugifyCollectionTitle } from "@shared/collection";
import { PAWAPAY_SANDBOX_COUNTRY, PAWAPAY_SANDBOX_CURRENCY, PAWAPAY_SANDBOX_PROVIDERS } from "@shared/payments";
import { PRICING_PLANS } from "@shared/pricing";
import * as db from "./db";
import { flattenPawaPayPaymentOptions, getPawaPayActiveConfiguration, getPawaPayDeposit, initiatePawaPayDeposit, initiatePawaPayPayout, predictPawaPayProvider } from "./pawapay";
import { canRequestWithdrawal, getOrganizerPayoutFeeAmount } from "@shared/withdrawals";
import { quoteFromXof, quoteToXof } from "./exchangeRates";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { storagePut } from "./storage";

const collectionInput = z.object({
  title: z.string().trim().min(4, "Le titre doit contenir au moins 4 caractères.").max(160),
  description: z.string().trim().min(10, "Ajoutez quelques mots pour expliquer la collecte.").max(2000),
  eventType: z.enum(EVENT_TYPES),
  customEventType: z.string().trim().min(2).max(100).optional(),
  goalAmount: z.number().int().min(5000, "L’objectif minimum est de 5 000 FCFA.").max(2_000_000_000),
  deadline: z.string().datetime().optional(),
  photoDataUrl: z.string().max(3_000_000).optional(),
}).superRefine((input, context) => {
  if (input.eventType === "autre" && !input.customEventType?.trim()) {
    context.addIssue({ code: "custom", path: ["customEventType"], message: "Précisez le type de collecte." });
  }
});

async function storeCollectionPhoto(photoDataUrl: string, organizerId: number) {
  const matched = photoDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!matched) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "La photo doit être au format PNG, JPEG ou WebP." });
  }

  const [, mimeType, encoded] = matched;
  const file = Buffer.from(encoded, "base64");
  if (file.length > 2_000_000) {
    throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "La photo ne doit pas dépasser 2 Mo." });
  }

  const extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const uploaded = await storagePut(`collections/${organizerId}/cover.${extension}`, file, mimeType);
  return uploaded.url;
}

async function getOperationalPawaPayOption(input: { country: string; currency: string; provider: string }, operationType: "DEPOSIT" | "PAYOUT") {
  const configuration = await getPawaPayActiveConfiguration(operationType);
  return flattenPawaPayPaymentOptions(configuration, operationType).find((option) => (
    option.status === "OPERATIONAL"
    && option.country === input.country
    && option.currency === input.currency
    && option.provider === input.provider
  ));
}

export const appRouter = router({
    // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),
  settings: router({
    mine: protectedProcedure.query(({ ctx }) => db.getOrganizerSettings(ctx.user.id)),
    update: protectedProcedure
      .input(z.object({ showContributorList: z.boolean(), showContributionMessages: z.boolean() }))
      .mutation(({ ctx, input }) => db.saveOrganizerSettings({ userId: ctx.user.id, ...input })),
  }),
  testimonials: router({
    published: publicProcedure.query(() => db.getPublishedTestimonials()),
    create: protectedProcedure
      .input(z.object({ rating: z.number().int().min(1).max(5), message: z.string().trim().min(20, "Partagez au moins une phrase sur votre expérience.").max(800) }))
      .mutation(async ({ ctx, input }) => {
        const id = await db.createTestimonial({ userId: ctx.user.id, rating: input.rating, message: input.message });
        return { id, status: "pending" as const };
      }),
  }),
  admin: router({
    overview: adminProcedure.query(() => db.getAdminOverview()),
    analytics: adminProcedure.input(z.object({ period: z.enum(["7d", "30d", "year"]) })).query(({ input }) => db.getAdminAnalytics(input.period)),
    collections: adminProcedure.query(() => db.getAdminCollections()),
    recentContributions: adminProcedure.query(() => db.getAdminRecentContributions()),
    pendingTestimonials: adminProcedure.query(() => db.getAdminPendingTestimonials()),
    withdrawals: adminProcedure.query(() => db.getAdminCollectionWithdrawals()),
    mobileMoneyDestinations: adminProcedure.query(() => db.getAdminMobileMoneyDestinations()),
    verifyMobileMoneyDestination: adminProcedure.input(z.object({ destinationId: z.number().int().positive() })).mutation(({ input }) => db.verifyMobileMoneyDestination(input.destinationId)),
    initiateMobileMoneyWithdrawal: adminProcedure.input(z.object({ withdrawalId: z.number().int().positive() })).mutation(async ({ input }) => {
      const withdrawal = await db.getCollectionWithdrawalById(input.withdrawalId);
      if (!withdrawal) throw new TRPCError({ code: "NOT_FOUND", message: "Demande de retrait introuvable." });
      if (withdrawal.status !== "pending_review") throw new TRPCError({ code: "CONFLICT", message: "Ce retrait a déjà été traité ou annulé." });
      const option = await getOperationalPawaPayOption(withdrawal, "PAYOUT");
      if (!option || withdrawal.amount < option.minAmount || withdrawal.amount > option.maxAmount) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Le payout n’est pas disponible pour cette destination ou ce montant." });
      }
      const response = await initiatePawaPayPayout({
        payoutId: withdrawal.payoutId,
        amount: withdrawal.amount,
        currency: withdrawal.currency,
        phoneNumber: withdrawal.phoneNumber,
        provider: withdrawal.provider,
        clientReferenceId: `W-${withdrawal.id}`,
      });
      return db.applyCollectionWithdrawalStatus({
        payoutId: withdrawal.payoutId,
        providerStatus: response.status ?? "UNKNOWN",
        failureCode: response.failureReason?.failureCode,
        failureMessage: response.failureReason?.failureMessage,
      });
    }),
  }),
  collections: router({
    create: protectedProcedure.input(collectionInput).mutation(async ({ ctx, input }) => {
      const suffix = nanoid(7).toLowerCase();
      const slug = `${slugifyCollectionTitle(input.title)}-${suffix}`;
      const photoUrl = input.photoDataUrl ? await storeCollectionPhoto(input.photoDataUrl, ctx.user.id) : undefined;
      const activeAssociation = await db.getActiveAssociationSubscriptionForUser(ctx.user.id);
      const id = await db.createCollection({
        organizerId: ctx.user.id,
        slug,
        title: input.title,
        description: input.description,
        eventType: input.eventType,
        customEventType: input.eventType === "autre" ? input.customEventType?.trim() : null,
        goalAmount: input.goalAmount,
        commissionPercent: activeAssociation ? PRICING_PLANS.association.collectionCommissionPercent : PRICING_PLANS.free.collectionCommissionPercent,
        deadline: input.deadline ? new Date(input.deadline) : null,
        photoUrl: photoUrl ?? null,
      });

      return { id, slug };
    }),
    mine: protectedProcedure.query(async ({ ctx }) => db.getOrganizerCollections(ctx.user.id)),
    update: protectedProcedure.input(z.object({
      slug: z.string().min(3).max(96),
      title: z.string().trim().min(5).max(120),
      description: z.string().trim().min(10).max(1500),
      goalAmount: z.number().int().min(1_000).max(1_000_000_000),
      deadline: z.string().datetime().nullable(),
    })).mutation(async ({ ctx, input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const summary = await db.getCollectionSummary(collection.id);
      if (input.goalAmount < summary.totalCollected) throw new TRPCError({ code: "BAD_REQUEST", message: "L’objectif ne peut pas être inférieur au montant déjà collecté." });
      const deadline = input.deadline ? new Date(input.deadline) : null;
      if (deadline && deadline.getTime() <= Date.now()) throw new TRPCError({ code: "BAD_REQUEST", message: "La date limite doit être dans le futur." });
      return db.updateCollectionDetails(collection.id, { title: input.title, description: input.description, goalAmount: input.goalAmount, deadline });
    }),
    setStatus: protectedProcedure.input(z.object({ slug: z.string().min(3).max(96), status: z.enum(["active", "closed"]) })).mutation(async ({ ctx, input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
      if (input.status === "active" && collection.deadline && collection.deadline.getTime() <= Date.now()) throw new TRPCError({ code: "BAD_REQUEST", message: "Prolongez d’abord la date limite avant de rouvrir cette collecte." });
      return db.setCollectionStatus(collection.id, input.status);
    }),
    delete: protectedProcedure.input(z.object({ slug: z.string().min(3).max(96) })).mutation(async ({ ctx, input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const result = await db.deleteCollectionWithoutFinancialActivity(collection.id);
      if (!result.deleted) throw new TRPCError({ code: "BAD_REQUEST", message: "Cette collecte contient des paiements, contributions ou retraits. Pour préserver la traçabilité, clôturez-la plutôt que de la supprimer." });
      return result;
    }),
    detail: protectedProcedure.input(z.object({ slug: z.string().min(3).max(96) })).query(async ({ ctx, input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
      }

      const [summary, contributionList] = await Promise.all([
        db.getCollectionSummary(collection.id),
        db.getContributionsForCollection(collection.id),
      ]);
      return { ...collection, ...summary, contributions: contributionList };
    }),
    publicBySlug: publicProcedure.input(z.object({ slug: z.string().min(3).max(96) })).query(async ({ input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection) return null;

      const [summary, latestContributions, settings] = await Promise.all([
        db.getCollectionSummary(collection.id),
        db.getContributionsForCollection(collection.id, 7),
        db.getOrganizerSettings(collection.organizerId),
      ]);
      const publicContributions = settings.showContributorList
        ? latestContributions.map((contribution) => ({
            ...contribution,
            message: settings.showContributionMessages ? contribution.message : null,
          }))
        : [];
      return {
        ...collection,
        ...summary,
        isOpen: collectionIsOpen(collection.deadline, collection.status),
        showContributorList: settings.showContributorList,
        showContributionMessages: settings.showContributionMessages,
        latestContributions: publicContributions,
      };
    }),
  }),
  payments: router({
    options: publicProcedure.input(z.object({ operationType: z.enum(["DEPOSIT", "PAYOUT"]) })).query(async ({ input }) => {
      const configuration = await getPawaPayActiveConfiguration(input.operationType);
      return flattenPawaPayPaymentOptions(configuration, input.operationType).filter((option) => option.status === "OPERATIONAL");
    }),
  }),
  withdrawals: router({
    destinations: protectedProcedure.query(async ({ ctx }) => db.getMobileMoneyDestinationsForUser(ctx.user.id)),
    registerDestination: protectedProcedure.input(z.object({
      country: z.string().length(3),
      currency: z.string().length(3),
      provider: z.string().min(3).max(64),
      phoneNumber: z.string().trim().regex(/^\d{8,18}$/, "Utilisez le format international sans le signe + ni espace."),
    })).mutation(async ({ ctx, input }) => {
      const option = await getOperationalPawaPayOption(input, "PAYOUT");
      if (!option) throw new TRPCError({ code: "BAD_REQUEST", message: "Cette destination Mobile Money n’est pas disponible pour les retraits." });
      const predicted = await predictPawaPayProvider(input.phoneNumber);
      if (predicted.country !== input.country || predicted.provider !== input.provider || !predicted.phoneNumber) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Le numéro ne correspond pas au pays et à l’opérateur sélectionnés." });
      }
      return db.createMobileMoneyDestination({ ...input, phoneNumber: predicted.phoneNumber, userId: ctx.user.id });
    }),
    overview: protectedProcedure.input(z.object({ slug: z.string().min(3).max(96) })).query(async ({ ctx, input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const [availability, destinations, withdrawals] = await Promise.all([
        db.getCollectionWithdrawalAvailability(collection.id),
        db.getMobileMoneyDestinationsForUser(ctx.user.id),
        db.getCollectionWithdrawals(collection.id),
      ]);
      return { collectionId: collection.id, currency: "XOF", ...availability, payoutFeeAmount: getOrganizerPayoutFeeAmount({ amount: 1, currency: "XOF" }), destinations, withdrawals };
    }),
    request: protectedProcedure.input(z.object({
      slug: z.string().min(3).max(96),
      destinationId: z.number().int().positive(),
      amount: z.number().int().positive(),
    })).mutation(async ({ ctx, input }) => {
      const collection = await db.getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const destination = await db.getMobileMoneyDestinationForUser(input.destinationId, ctx.user.id);
      if (!destination) throw new TRPCError({ code: "NOT_FOUND", message: "Destination Mobile Money introuvable." });
      if (destination.currency !== "XOF") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Cette collecte est tenue en FCFA. Les retraits dans une autre devise exigent d’abord la configuration du règlement de change pawaPay." });
      }
      const option = await getOperationalPawaPayOption(destination, "PAYOUT");
      if (!option || input.amount < option.minAmount || input.amount > option.maxAmount) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Le montant n’est pas accepté par cet opérateur Mobile Money." });
      }
      const availableBalance = await db.getCollectionWithdrawableBalance(collection.id);
      const payoutFeeAmount = getOrganizerPayoutFeeAmount({ amount: input.amount, currency: destination.currency });
      const eligibility = canRequestWithdrawal({ amount: input.amount, payoutFeeAmount, availableBalance, destinationVerified: destination.status === "verified" });
      if (!eligibility.ok) throw new TRPCError({ code: "BAD_REQUEST", message: eligibility.reason });
      return db.createCollectionWithdrawal({
        collectionId: collection.id,
        organizerId: ctx.user.id,
        destinationId: destination.id,
        payoutId: crypto.randomUUID(),
        amount: input.amount,
        payoutFeeAmount,
        currency: destination.currency,
        country: destination.country,
        provider: destination.provider,
        phoneNumber: destination.phoneNumber,
      });
    }),
  }),
  contributions: router({
    quote: publicProcedure.input(z.object({ amount: z.number().int().positive(), currency: z.string().length(3) })).query(async ({ input }) => quoteToXof(input.amount, input.currency)),
    initiatePawaPay: publicProcedure
      .input(
        z.object({
          slug: z.string().min(3).max(96),
          amount: z.number().int().min(1, "Indiquez un montant valide.").max(2_000_000_000),
          contributorName: z.string().trim().min(2, "Indiquez votre nom.").max(120),
          message: z.string().trim().max(500).optional(),
          phoneNumber: z.string().trim().regex(/^\d{8,18}$/, "Utilisez le format international sans le signe + ni espace."),
          country: z.string().length(3),
          currency: z.string().length(3),
          provider: z.string().min(3).max(64),
        }),
      )
      .mutation(async ({ input }) => {
        const collection = await db.getCollectionBySlug(input.slug);
        if (!collection) throw new TRPCError({ code: "NOT_FOUND", message: "Collecte introuvable." });
        if (!collectionIsOpen(collection.deadline, collection.status)) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Cette collecte est clôturée." });
        }
        const activeAssociation = await db.getActiveAssociationSubscriptionForUser(collection.organizerId);
        const commissionPercent = activeAssociation ? PRICING_PLANS.association.collectionCommissionPercent : PRICING_PLANS.free.collectionCommissionPercent;
        const option = await getOperationalPawaPayOption(input, "DEPOSIT");
        if (!option || input.amount < option.minAmount || input.amount > option.maxAmount) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Le montant, le pays ou l’opérateur sélectionné n’est pas disponible pour ce paiement." });
        }
        const quote = await quoteToXof(input.amount, input.currency);
        const depositId = crypto.randomUUID();
        await db.createPawaPayment({
          depositId,
          collectionId: collection.id,
          amount: quote.targetAmount,
          commissionPercent,
          sourceAmount: quote.sourceAmount,
          sourceCurrency: quote.sourceCurrency,
          exchangeRateToXof: quote.rate.toFixed(8),
          exchangeQuotedAt: quote.quotedAt,
          contributorName: input.contributorName,
          message: input.message || null,
          phoneNumber: input.phoneNumber,
          provider: input.provider,
          country: input.country,
          currency: input.currency,
        });
        try {
          const response = await initiatePawaPayDeposit({ depositId, amount: input.amount, currency: input.currency, phoneNumber: input.phoneNumber, provider: input.provider, clientReferenceId: `COL-${collection.id}` });
          const payment = await db.applyPawaPaymentStatus({
            depositId,
            providerStatus: response.status ?? "ACCEPTED",
            failureCode: response.failureReason?.failureCode,
            failureMessage: response.failureReason?.failureMessage,
          });
          return { depositId, status: payment?.status ?? "pending", providerStatus: response.status ?? "ACCEPTED", failureMessage: payment?.failureMessage ?? null, sourceAmount: quote.sourceAmount, sourceCurrency: quote.sourceCurrency, amountXof: quote.targetAmount, exchangeRateToXof: quote.rate };
        } catch (error) {
          return { depositId, status: "pending" as const, providerStatus: "UNKNOWN", failureMessage: error instanceof Error ? error.message : "La demande est en cours de vérification.", sourceAmount: quote.sourceAmount, sourceCurrency: quote.sourceCurrency, amountXof: quote.targetAmount, exchangeRateToXof: quote.rate };
        }
      }),
    paymentStatus: publicProcedure.input(z.object({ depositId: z.string().uuid() })).query(async ({ input }) => {
      let payment = await db.getPawaPaymentByDepositId(input.depositId);
      if (!payment) throw new TRPCError({ code: "NOT_FOUND", message: "Paiement introuvable." });
      if (payment.status === "pending") {
        try {
          const lookup = await getPawaPayDeposit(input.depositId);
          if (lookup.status === "FOUND" && lookup.data) {
            payment = await db.applyPawaPaymentStatus({
              depositId: input.depositId,
              providerStatus: lookup.data.status,
              providerTransactionId: lookup.data.providerTransactionId,
              failureCode: lookup.data.failureReason?.failureCode,
              failureMessage: lookup.data.failureReason?.failureMessage,
            }) ?? payment;
          }
        } catch {
          // Les erreurs réseau laissent volontairement le paiement en attente : l’identifiant permet une nouvelle vérification.
        }
      }
      return { depositId: payment.depositId, status: payment.status, providerStatus: payment.providerStatus, failureMessage: payment.failureMessage };
    }),
  }),
  subscriptions: router({
    mine: protectedProcedure.query(async ({ ctx }) => {
      const [subscription, activeSubscription] = await Promise.all([
        db.getLatestAssociationSubscriptionForUser(ctx.user.id),
        db.getActiveAssociationSubscriptionForUser(ctx.user.id),
      ]);
      return subscription ? { ...subscription, isActive: Boolean(activeSubscription), activeEndsAt: activeSubscription?.endsAt ?? null } : null;
    }),
    initiateAssociationPawaPay: protectedProcedure
      .input(z.object({
        phoneNumber: z.string().trim().regex(/^\d{8,18}$/, "Utilisez le format international sans le signe + ni espace."),
        country: z.string().length(3),
        currency: z.string().length(3),
        provider: z.string().min(3).max(64),
      }))
      .mutation(async ({ ctx, input }) => {
        const option = await getOperationalPawaPayOption(input, "DEPOSIT");
        if (!option) throw new TRPCError({ code: "BAD_REQUEST", message: "Cette option Mobile Money n’est pas disponible pour l’abonnement." });
        const quote = await quoteFromXof(PRICING_PLANS.association.monthlyPrice, input.currency);
        if (quote.targetAmount < option.minAmount || quote.targetAmount > option.maxAmount) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Le montant converti de l’abonnement n’est pas accepté par cet opérateur." });
        }
        const depositId = crypto.randomUUID();
        await db.createAssociationSubscription({
          userId: ctx.user.id,
          depositId,
          amount: quote.targetAmount,
          phoneNumber: input.phoneNumber,
          provider: input.provider,
          country: input.country,
          currency: input.currency,
        });
        try {
          const response = await initiatePawaPayDeposit({
            depositId,
            amount: quote.targetAmount,
            currency: input.currency,
            phoneNumber: input.phoneNumber,
            provider: input.provider,
            clientReferenceId: `ASSOC-${ctx.user.id}`,
          });
          const subscription = await db.applyAssociationSubscriptionStatus({
            depositId,
            providerStatus: response.status ?? "ACCEPTED",
            failureCode: response.failureReason?.failureCode,
            failureMessage: response.failureReason?.failureMessage,
          });
          return { depositId, status: subscription?.status ?? "pending", providerStatus: response.status ?? "ACCEPTED", failureMessage: subscription?.failureMessage ?? null, endsAt: subscription?.endsAt ?? null, sourceAmount: quote.targetAmount, sourceCurrency: input.currency, amountXof: PRICING_PLANS.association.monthlyPrice };
        } catch (error) {
          return { depositId, status: "pending" as const, providerStatus: "UNKNOWN", failureMessage: error instanceof Error ? error.message : "La demande est en cours de vérification.", endsAt: null, sourceAmount: quote.targetAmount, sourceCurrency: input.currency, amountXof: PRICING_PLANS.association.monthlyPrice };
        }
      }),
    associationPaymentStatus: protectedProcedure
      .input(z.object({ depositId: z.string().uuid() }))
      .query(async ({ ctx, input }) => {
        let subscription = await db.getAssociationSubscriptionByDepositId(input.depositId);
        if (!subscription || subscription.userId !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND", message: "Abonnement introuvable." });
        if (subscription.status === "pending") {
          try {
            const lookup = await getPawaPayDeposit(input.depositId);
            if (lookup.status === "FOUND" && lookup.data) {
              subscription = await db.applyAssociationSubscriptionStatus({
                depositId: input.depositId,
                providerStatus: lookup.data.status,
                providerTransactionId: lookup.data.providerTransactionId,
                failureCode: lookup.data.failureReason?.failureCode,
                failureMessage: lookup.data.failureReason?.failureMessage,
              }) ?? subscription;
            }
          } catch {
            // Une erreur de réseau laisse l’abonnement en attente pour permettre une nouvelle vérification.
          }
        }
        return { depositId: subscription.depositId, status: subscription.status, providerStatus: subscription.providerStatus, failureMessage: subscription.failureMessage, endsAt: subscription.endsAt };
      }),
  }),
});

export type AppRouter = typeof appRouter;
