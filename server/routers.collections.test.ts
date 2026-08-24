import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({
  createCollection: vi.fn(),
  createContribution: vi.fn(),
  createPawaPayment: vi.fn(),
  getPawaPaymentByDepositId: vi.fn(),
  applyPawaPaymentStatus: vi.fn(),
  createAssociationSubscription: vi.fn(),
  getAssociationSubscriptionByDepositId: vi.fn(),
  getLatestAssociationSubscriptionForUser: vi.fn(),
  getActiveAssociationSubscriptionForUser: vi.fn(),
  applyAssociationSubscriptionStatus: vi.fn(),
  getCollectionBySlug: vi.fn(),
  getCollectionSummary: vi.fn(),
  updateCollectionDetails: vi.fn(),
  setCollectionStatus: vi.fn(),
  deleteCollectionWithoutFinancialActivity: vi.fn(),
  getContributionsForCollection: vi.fn(),
  getOrganizerCollections: vi.fn(),
  getOrganizerSettings: vi.fn(),
  saveOrganizerSettings: vi.fn(),
  getMobileMoneyDestinationsForUser: vi.fn(),
  getMobileMoneyDestinationForUser: vi.fn(),
  createMobileMoneyDestination: vi.fn(),
  getCollectionWithdrawableBalance: vi.fn(),
  getCollectionWithdrawalAvailability: vi.fn(),
  getCollectionWithdrawals: vi.fn(),
  createCollectionWithdrawal: vi.fn(),
  createTestimonial: vi.fn(),
  getPublishedTestimonials: vi.fn(),
}));

vi.mock("./storage", () => ({ storagePut: vi.fn() }));
vi.mock("./pawapay", () => ({ initiatePawaPayDeposit: vi.fn(), getPawaPayDeposit: vi.fn(), getPawaPayActiveConfiguration: vi.fn(), flattenPawaPayPaymentOptions: vi.fn(), predictPawaPayProvider: vi.fn() }));
vi.mock("./exchangeRates", () => ({ quoteToXof: vi.fn(async (amount: number, currency: string) => ({ sourceAmount: amount, sourceCurrency: currency, targetAmount: amount, rate: 1, quotedAt: new Date("2026-08-14T12:00:00.000Z") })), quoteFromXof: vi.fn(async (amount: number, currency: string) => ({ sourceAmount: amount, targetCurrency: currency, targetAmount: amount, rate: 1, quotedAt: new Date("2026-08-14T12:00:00.000Z") })) }));

import * as db from "./db";
import * as pawapay from "./pawapay";
import * as exchangeRates from "./exchangeRates";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

const organizer = {
  id: 7,
  openId: "organizer-id",
  email: "organisateur@example.com",
  name: "Mariam Fall",
  loginMethod: "manus",
  role: "user" as const,
  createdAt: new Date(),
  updatedAt: new Date(),
  lastSignedIn: new Date(),
};

function context(user: TrpcContext["user"] = organizer): TrpcContext {
  return {
    user,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

const validCollection = {
  title: "Obsèques de notre maman",
  description: "Une collecte familiale transparente pour accompagner la famille.",
  eventType: "obseques" as const,
  goalAmount: 500000,
};

describe("routes collections", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pawapay.getPawaPayActiveConfiguration).mockResolvedValue({ countries: [] } as never);
    vi.mocked(pawapay.flattenPawaPayPaymentOptions).mockReturnValue([{ country: "CIV", currency: "XOF", provider: "ORANGE_CIV", status: "OPERATIONAL", minAmount: 100, maxAmount: 2_000_000, countryName: "Côte d’Ivoire", providerName: "Orange Money", dialCode: "225", decimalsInAmount: "NONE" }]);
  });

  it("protège la création d’une collecte", async () => {
    const caller = appRouter.createCaller(context(null));
    await expect(caller.collections.create(validCollection)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("renvoie les préférences de visibilité de l’organisateur", async () => {
    vi.mocked(db.getOrganizerSettings).mockResolvedValue({ userId: organizer.id, showContributorList: true, showContributionMessages: false } as never);
    const caller = appRouter.createCaller(context());
    await expect(caller.settings.mine()).resolves.toMatchObject({ showContributorList: true, showContributionMessages: false });
  });

  it("enregistre les préférences de visibilité de l’organisateur", async () => {
    vi.mocked(db.saveOrganizerSettings).mockResolvedValue({ userId: organizer.id, showContributorList: false, showContributionMessages: false } as never);
    const caller = appRouter.createCaller(context());
    await expect(caller.settings.update({ showContributorList: false, showContributionMessages: false }))
      .resolves.toMatchObject({ showContributorList: false, showContributionMessages: false });
    expect(db.saveOrganizerSettings).toHaveBeenCalledWith({ userId: organizer.id, showContributorList: false, showContributionMessages: false });
  });

  it("soumet un avis authentique à la modération", async () => {
    vi.mocked(db.createTestimonial).mockResolvedValue(71 as never);
    const caller = appRouter.createCaller(context());
    await expect(caller.testimonials.create({ rating: 5, message: "La collecte est devenue beaucoup plus simple à organiser pour notre famille." }))
      .resolves.toEqual({ id: 71, status: "pending" });
    expect(db.createTestimonial).toHaveBeenCalledWith(expect.objectContaining({ userId: organizer.id, rating: 5 }));
  });

  it("renvoie uniquement les avis qui ont été publiés", async () => {
    vi.mocked(db.getPublishedTestimonials).mockResolvedValue([{ id: 1, rating: 4, message: "Un retour vérifié.", status: "published" }] as never);
    const caller = appRouter.createCaller(context(null));
    await expect(caller.testimonials.published()).resolves.toEqual([{ id: 1, rating: 4, message: "Un retour vérifié.", status: "published" }]);
  });

  it("attache une collecte créée à l’organisateur connecté", async () => {
    vi.mocked(db.createCollection).mockResolvedValue(42 as never);
    vi.mocked(db.getActiveAssociationSubscriptionForUser).mockResolvedValue(undefined);
    const caller = appRouter.createCaller(context());
    const result = await caller.collections.create(validCollection);

    expect(result).toMatchObject({ id: 42, slug: expect.stringMatching(/^obseques-de-notre-maman-/) });
    expect(db.createCollection).toHaveBeenCalledWith(expect.objectContaining({
      organizerId: organizer.id,
      title: validCollection.title,
      goalAmount: validCollection.goalAmount,
      commissionPercent: 3,
    }));
  });

  it("applique 0 % de commission aux collectes créées pendant une offre Association active", async () => {
    vi.mocked(db.createCollection).mockResolvedValue(44 as never);
    vi.mocked(db.getActiveAssociationSubscriptionForUser).mockResolvedValue({ userId: organizer.id, status: "active", endsAt: new Date("2026-09-14T00:00:00.000Z") } as never);
    const caller = appRouter.createCaller(context());

    await caller.collections.create(validCollection);
    expect(db.createCollection).toHaveBeenCalledWith(expect.objectContaining({ organizerId: organizer.id, commissionPercent: 0 }));
  });

  it("exige une précision lorsque le type de collecte est autre", async () => {
    const caller = appRouter.createCaller(context());
    await expect(caller.collections.create({ ...validCollection, eventType: "autre" }))
      .rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.createCollection).not.toHaveBeenCalled();
  });

  it("enregistre le type personnalisé fourni pour une collecte autre", async () => {
    vi.mocked(db.createCollection).mockResolvedValue(43 as never);
    const caller = appRouter.createCaller(context());
    await caller.collections.create({ ...validCollection, eventType: "autre", customEventType: "Soutien scolaire" });
    expect(db.createCollection).toHaveBeenCalledWith(expect.objectContaining({
      eventType: "autre",
      customEventType: "Soutien scolaire",
    }));
  });

  it("refuse toute contribution lorsque la collecte est clôturée", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, status: "closed", deadline: null } as never);
    const caller = appRouter.createCaller(context(null));

    await expect(caller.contributions.initiatePawaPay({ slug: "obsèques-famille", amount: 10000, contributorName: "Awa Ndiaye", phoneNumber: "2250734567890", country: "CIV", currency: "XOF", provider: "ORANGE_CIV" }))
      .rejects.toMatchObject({ code: "BAD_REQUEST", message: "Cette collecte est clôturée." });
    expect(db.createPawaPayment).not.toHaveBeenCalled();
  });

  it("crée un paiement Mobile Money en attente sur une collecte active", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, status: "active", deadline: null } as never);
    vi.mocked(db.getActiveAssociationSubscriptionForUser).mockResolvedValue(undefined);
    vi.mocked(db.createPawaPayment).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000111", status: "pending" } as never);
    vi.mocked(pawapay.initiatePawaPayDeposit).mockResolvedValue({ status: "ACCEPTED" } as never);
    vi.mocked(db.applyPawaPaymentStatus).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000111", status: "pending", failureMessage: null } as never);
    const caller = appRouter.createCaller(context(null));

    await expect(caller.contributions.initiatePawaPay({ slug: "mariage-fall", amount: 25000, contributorName: "Ibrahima Fall", message: "Avec tout notre soutien", phoneNumber: "2250734567890", country: "CIV", currency: "XOF", provider: "ORANGE_CIV" }))
      .resolves.toMatchObject({ status: "pending", providerStatus: "ACCEPTED" });
    expect(db.createPawaPayment).toHaveBeenCalledWith(expect.objectContaining({
      collectionId: 11,
      amount: 25000,
      commissionPercent: 3,
      contributorName: "Ibrahima Fall",
      message: "Avec tout notre soutien",
      provider: "ORANGE_CIV",
    }));
  });

  it("applique 0 % à une contribution lorsque l’organisateur a une offre Association active", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, status: "active", deadline: null } as never);
    vi.mocked(db.getActiveAssociationSubscriptionForUser).mockResolvedValue({ userId: organizer.id, status: "active", endsAt: new Date("2026-09-14T00:00:00.000Z") } as never);
    vi.mocked(db.createPawaPayment).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000112", status: "pending" } as never);
    vi.mocked(pawapay.initiatePawaPayDeposit).mockResolvedValue({ status: "ACCEPTED" } as never);
    vi.mocked(db.applyPawaPaymentStatus).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000112", status: "pending", failureMessage: null } as never);
    const caller = appRouter.createCaller(context(null));

    await caller.contributions.initiatePawaPay({ slug: "mariage-fall", amount: 25000, contributorName: "Ibrahima Fall", phoneNumber: "2250734567890", country: "CIV", currency: "XOF", provider: "ORANGE_CIV" });
    expect(db.createPawaPayment).toHaveBeenCalledWith(expect.objectContaining({ commissionPercent: 0 }));
  });

  it("envoie le montant local à l’opérateur et enregistre l’équivalent FCFA du devis", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, status: "active", deadline: null } as never);
    vi.mocked(db.getActiveAssociationSubscriptionForUser).mockResolvedValue(undefined);
    vi.mocked(db.createPawaPayment).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000119", status: "pending" } as never);
    vi.mocked(pawapay.getPawaPayActiveConfiguration).mockResolvedValue({ countries: [] } as never);
    vi.mocked(pawapay.flattenPawaPayPaymentOptions).mockReturnValue([{ country: "GHA", currency: "GHS", provider: "MTN_MOMO_GHA", status: "OPERATIONAL", minAmount: 1, maxAmount: 1_000_000, countryName: "Ghana", providerName: "MTN MoMo", dialCode: "233", decimalsInAmount: "TWO_PLACES" }]);
    vi.mocked(exchangeRates.quoteToXof).mockResolvedValue({ sourceAmount: 200, sourceCurrency: "GHS", targetAmount: 12_500, rate: 62.5, quotedAt: new Date("2026-08-14T12:00:00.000Z") });
    vi.mocked(pawapay.initiatePawaPayDeposit).mockResolvedValue({ status: "ACCEPTED" } as never);
    vi.mocked(db.applyPawaPaymentStatus).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000119", status: "pending", failureMessage: null } as never);
    const caller = appRouter.createCaller(context(null));

    await caller.contributions.initiatePawaPay({ slug: "mariage-fall", amount: 200, contributorName: "Ama Mensah", phoneNumber: "233241234567", country: "GHA", currency: "GHS", provider: "MTN_MOMO_GHA" });

    expect(pawapay.initiatePawaPayDeposit).toHaveBeenCalledWith(expect.objectContaining({ amount: 200, currency: "GHS", provider: "MTN_MOMO_GHA" }));
    expect(db.createPawaPayment).toHaveBeenCalledWith(expect.objectContaining({ amount: 12_500, sourceAmount: 200, sourceCurrency: "GHS", exchangeRateToXof: "62.50000000" }));
  });

  it("met à jour un paiement en attente lorsqu’un statut final est renvoyé par pawaPay", async () => {
    const depositId = "00000000-0000-4000-8000-000000000222";
    vi.mocked(db.getPawaPaymentByDepositId).mockResolvedValue({ depositId, status: "pending", amount: 15000, collectionId: 11, providerStatus: "ACCEPTED", failureMessage: null } as never);
    vi.mocked(pawapay.getPawaPayDeposit).mockResolvedValue({ status: "FOUND", data: { depositId, status: "COMPLETED", providerTransactionId: "sandbox-transaction" } } as never);
    vi.mocked(db.applyPawaPaymentStatus).mockResolvedValue({ depositId, status: "completed", amount: 15000, collectionId: 11, providerStatus: "COMPLETED", failureMessage: null } as never);
    const caller = appRouter.createCaller(context(null));

    await expect(caller.contributions.paymentStatus({ depositId })).resolves.toMatchObject({ status: "completed", providerStatus: "COMPLETED" });
    expect(db.applyPawaPaymentStatus).toHaveBeenCalledWith(expect.objectContaining({ depositId, providerStatus: "COMPLETED" }));
  });

  it("propage un refus pawaPay sans créer de contribution", async () => {
    const depositId = "00000000-0000-4000-8000-000000000333";
    const failureMessage = "Le client a annulé l’autorisation de paiement.";
    vi.mocked(db.getPawaPaymentByDepositId).mockResolvedValue({ depositId, status: "pending", amount: 15000, collectionId: 11, providerStatus: "ACCEPTED", failureMessage: null } as never);
    vi.mocked(pawapay.getPawaPayDeposit).mockResolvedValue({ status: "FOUND", data: { depositId, status: "FAILED", failureReason: { failureCode: "PAYMENT_NOT_APPROVED", failureMessage } } } as never);
    vi.mocked(db.applyPawaPaymentStatus).mockResolvedValue({ depositId, status: "failed", amount: 15000, collectionId: 11, providerStatus: "FAILED", failureMessage } as never);
    const caller = appRouter.createCaller(context(null));

    await expect(caller.contributions.paymentStatus({ depositId })).resolves.toMatchObject({ status: "failed", providerStatus: "FAILED", failureMessage });
    expect(db.applyPawaPaymentStatus).toHaveBeenCalledWith(expect.objectContaining({ depositId, providerStatus: "FAILED", failureCode: "PAYMENT_NOT_APPROVED", failureMessage }));
    expect(db.createContribution).not.toHaveBeenCalled();
  });

  it("crée une demande Association de 5 000 FCFA avec pawaPay", async () => {
    vi.mocked(db.createAssociationSubscription).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000666", status: "pending" } as never);
    vi.mocked(pawapay.initiatePawaPayDeposit).mockResolvedValue({ status: "ACCEPTED" } as never);
    vi.mocked(db.applyAssociationSubscriptionStatus).mockResolvedValue({ depositId: "00000000-0000-4000-8000-000000000666", status: "pending", failureMessage: null, endsAt: null } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.subscriptions.initiateAssociationPawaPay({ phoneNumber: "2250734567890", country: "CIV", currency: "XOF", provider: "ORANGE_CIV" })).resolves.toMatchObject({ status: "pending", providerStatus: "ACCEPTED" });
    expect(db.createAssociationSubscription).toHaveBeenCalledWith(expect.objectContaining({ userId: organizer.id, amount: 5000, provider: "ORANGE_CIV" }));
    expect(pawapay.initiatePawaPayDeposit).toHaveBeenCalledWith(expect.objectContaining({ amount: 5000, provider: "ORANGE_CIV", clientReferenceId: `ASSOC-${organizer.id}` }));
  });

  it("conserve l’offre Association active lorsqu’un renouvellement plus récent est encore en attente", async () => {
    const activeEndsAt = new Date("2026-09-14T00:00:00.000Z");
    vi.mocked(db.getLatestAssociationSubscriptionForUser).mockResolvedValue({ userId: organizer.id, status: "pending", endsAt: null } as never);
    vi.mocked(db.getActiveAssociationSubscriptionForUser).mockResolvedValue({ userId: organizer.id, status: "active", endsAt: activeEndsAt } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.subscriptions.mine()).resolves.toMatchObject({ status: "pending", isActive: true, activeEndsAt });
  });

  it("bloque un retrait tant que la destination Mobile Money n’est pas vérifiée", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, status: "active", deadline: null } as never);
    vi.mocked(db.getMobileMoneyDestinationForUser).mockResolvedValue({ id: 3, userId: organizer.id, country: "CIV", currency: "XOF", provider: "ORANGE_CIV", phoneNumber: "2250734567890", status: "pending" } as never);
    vi.mocked(db.getCollectionWithdrawableBalance).mockResolvedValue(100_000);
    vi.mocked(pawapay.getPawaPayActiveConfiguration).mockResolvedValue({ countries: [] } as never);
    vi.mocked(pawapay.flattenPawaPayPaymentOptions).mockReturnValue([{ country: "CIV", currency: "XOF", provider: "ORANGE_CIV", status: "OPERATIONAL", minAmount: 100, maxAmount: 2_000_000, countryName: "Côte d’Ivoire", providerName: "Orange", dialCode: "225", decimalsInAmount: "NONE" }]);
    const caller = appRouter.createCaller(context());

    await expect(caller.withdrawals.request({ slug: "mariage-fall", destinationId: 3, amount: 10_000 })).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("doit être vérifiée") });
    expect(db.createCollectionWithdrawal).not.toHaveBeenCalled();
  });

  it("valide immédiatement une destination dont le pays et l’opérateur sont confirmés par pawaPay", async () => {
    vi.mocked(pawapay.predictPawaPayProvider).mockResolvedValue({ country: "CIV", provider: "ORANGE_CIV", phoneNumber: "2250734567890" });
    vi.mocked(db.createMobileMoneyDestination).mockResolvedValue({ id: 6, userId: organizer.id, country: "CIV", currency: "XOF", provider: "ORANGE_CIV", phoneNumber: "2250734567890", status: "verified" } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.withdrawals.registerDestination({ country: "CIV", currency: "XOF", provider: "ORANGE_CIV", phoneNumber: "2250734567890" })).resolves.toMatchObject({ id: 6, status: "verified" });
    expect(db.createMobileMoneyDestination).toHaveBeenCalledWith({ userId: organizer.id, country: "CIV", currency: "XOF", provider: "ORANGE_CIV", phoneNumber: "2250734567890" });
  });

  it("expose immédiatement les fonds confirmés dans la synthèse de retrait", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, status: "active", deadline: null } as never);
    vi.mocked(db.getCollectionWithdrawalAvailability).mockResolvedValue({ availableBalance: 19_400, safetyHoldAmount: 0, safetyHoldCount: 0, nextAvailableAt: null } as never);
    vi.mocked(db.getMobileMoneyDestinationsForUser).mockResolvedValue([] as never);
    vi.mocked(db.getCollectionWithdrawals).mockResolvedValue([] as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.withdrawals.overview({ slug: "mariage-fall" })).resolves.toMatchObject({ availableBalance: 19_400, safetyHoldAmount: 0, safetyHoldCount: 0, nextAvailableAt: null });
  });

  it("bloque un retrait dans une devise différente du solde FCFA avant configuration du change de règlement", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, status: "active", deadline: null } as never);
    vi.mocked(db.getMobileMoneyDestinationForUser).mockResolvedValue({ id: 4, userId: organizer.id, country: "GHA", currency: "GHS", provider: "MTN_MOMO_GHA", phoneNumber: "233593456789", status: "verified" } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.withdrawals.request({ slug: "mariage-fall", destinationId: 4, amount: 1_000 }))
      .rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("devise") });
  });

  it("active l’abonnement Association uniquement après un statut pawaPay COMPLETED", async () => {
    const depositId = "00000000-0000-4000-8000-000000000777";
    const endsAt = new Date("2026-09-14T00:00:00.000Z");
    vi.mocked(db.getAssociationSubscriptionByDepositId).mockResolvedValue({ depositId, userId: organizer.id, status: "pending", providerStatus: "ACCEPTED", failureMessage: null } as never);
    vi.mocked(pawapay.getPawaPayDeposit).mockResolvedValue({ status: "FOUND", data: { depositId, status: "COMPLETED", providerTransactionId: "subscription-sandbox" } } as never);
    vi.mocked(db.applyAssociationSubscriptionStatus).mockResolvedValue({ depositId, userId: organizer.id, status: "active", providerStatus: "COMPLETED", failureMessage: null, endsAt } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.subscriptions.associationPaymentStatus({ depositId })).resolves.toMatchObject({ status: "active", providerStatus: "COMPLETED", endsAt });
    expect(db.applyAssociationSubscriptionStatus).toHaveBeenCalledWith(expect.objectContaining({ depositId, providerStatus: "COMPLETED" }));
  });

  it("renvoie le motif d’un abonnement Association refusé sans activation", async () => {
    const depositId = "00000000-0000-4000-8000-000000000888";
    const failureMessage = "Le client a annulé l’autorisation de paiement.";
    vi.mocked(db.getAssociationSubscriptionByDepositId).mockResolvedValue({ depositId, userId: organizer.id, status: "pending", providerStatus: "ACCEPTED", failureMessage: null } as never);
    vi.mocked(pawapay.getPawaPayDeposit).mockResolvedValue({ status: "FOUND", data: { depositId, status: "FAILED", failureReason: { failureCode: "PAYMENT_NOT_APPROVED", failureMessage } } } as never);
    vi.mocked(db.applyAssociationSubscriptionStatus).mockResolvedValue({ depositId, userId: organizer.id, status: "failed", providerStatus: "FAILED", failureMessage, endsAt: null } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.subscriptions.associationPaymentStatus({ depositId })).resolves.toMatchObject({ status: "failed", failureMessage, endsAt: null });
    expect(db.applyAssociationSubscriptionStatus).toHaveBeenCalledWith(expect.objectContaining({ depositId, providerStatus: "FAILED", failureCode: "PAYMENT_NOT_APPROVED", failureMessage }));
  });

  it("interdit à un organisateur de consulter la collecte d’un autre compte", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 12, organizerId: 99 } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.collections.detail({ slug: "collecte-privee" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("empêche de réduire l’objectif sous le total déjà collecté", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, deadline: null } as never);
    vi.mocked(db.getCollectionSummary).mockResolvedValue({ totalCollected: 25_000, contributorCount: 2 } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.collections.update({ slug: "mariage-fall", title: "Mariage Fall", description: "Une collecte transparente pour accompagner notre famille.", goalAmount: 20_000, deadline: null }))
      .rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("objectif") });
    expect(db.updateCollectionDetails).not.toHaveBeenCalled();
  });

  it("met à jour une collecte appartenant à l’organisateur", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, deadline: null } as never);
    vi.mocked(db.getCollectionSummary).mockResolvedValue({ totalCollected: 25_000, contributorCount: 2 } as never);
    vi.mocked(db.updateCollectionDetails).mockResolvedValue({ id: 11, title: "Mariage Fall actualisé" } as never);
    const caller = appRouter.createCaller(context());

    await caller.collections.update({ slug: "mariage-fall", title: "Mariage Fall actualisé", description: "Une collecte transparente pour accompagner notre famille.", goalAmount: 100_000, deadline: null });
    expect(db.updateCollectionDetails).toHaveBeenCalledWith(11, expect.objectContaining({ title: "Mariage Fall actualisé", goalAmount: 100_000, deadline: null }));
  });

  it("clôture une collecte appartenant à l’organisateur", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id, deadline: null } as never);
    vi.mocked(db.setCollectionStatus).mockResolvedValue({ id: 11, status: "closed" } as never);
    const caller = appRouter.createCaller(context());

    await caller.collections.setStatus({ slug: "mariage-fall", status: "closed" });
    expect(db.setCollectionStatus).toHaveBeenCalledWith(11, "closed");
  });

  it("refuse la suppression d’une collecte avec un historique financier", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id } as never);
    vi.mocked(db.deleteCollectionWithoutFinancialActivity).mockResolvedValue({ deleted: false, paymentCount: 1, contributionCount: 1, withdrawalCount: 0 } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.collections.delete({ slug: "mariage-fall" })).rejects.toMatchObject({ code: "BAD_REQUEST", message: expect.stringContaining("traçabilité") });
  });

  it("supprime une collecte vide appartenant à l’organisateur", async () => {
    vi.mocked(db.getCollectionBySlug).mockResolvedValue({ id: 11, organizerId: organizer.id } as never);
    vi.mocked(db.deleteCollectionWithoutFinancialActivity).mockResolvedValue({ deleted: true, paymentCount: 0, contributionCount: 0, withdrawalCount: 0 } as never);
    const caller = appRouter.createCaller(context());

    await expect(caller.collections.delete({ slug: "mariage-fall" })).resolves.toMatchObject({ deleted: true });
  });
});
