import type { Express, Request, Response } from "express";
import * as db from "./db";
import { getPawaPayDeposit, getPawaPayPayout } from "./pawapay";

type PawaPayCallback = {
  depositId?: string;
  payoutId?: string;
};

export function registerPawaPayWebhook(app: Express) {
  app.post("/api/pawapay/callback", async (req: Request, res: Response) => {
    const payload = req.body as PawaPayCallback;
    if (!payload.depositId) {
      res.status(400).json({ error: "depositId est requis." });
      return;
    }
    try {
      const lookup = await getPawaPayDeposit(payload.depositId);
      if (lookup.status === "FOUND" && lookup.data) {
        const statusInput = {
          depositId: payload.depositId,
          providerStatus: lookup.data.status,
          providerTransactionId: lookup.data.providerTransactionId,
          failureCode: lookup.data.failureReason?.failureCode,
          failureMessage: lookup.data.failureReason?.failureMessage,
        };
        const contributionPayment = await db.getPawaPaymentByDepositId(payload.depositId);
        if (contributionPayment) await db.applyPawaPaymentStatus(statusInput);
        else await db.applyAssociationSubscriptionStatus(statusInput);
      }
      res.status(200).json({ received: true });
    } catch (error) {
      console.error("[pawaPay] Échec du traitement de callback", error);
      res.status(500).json({ error: "Impossible de traiter le callback." });
    }
  });

  app.post("/api/pawapay/payout-callback", async (req: Request, res: Response) => {
    const payload = req.body as PawaPayCallback;
    if (!payload.payoutId) {
      res.status(400).json({ error: "payoutId est requis." });
      return;
    }
    try {
      const lookup = await getPawaPayPayout(payload.payoutId);
      if (lookup.status === "FOUND" && lookup.data) {
        await db.applyCollectionWithdrawalStatus({
          payoutId: payload.payoutId,
          providerStatus: lookup.data.status,
          providerTransactionId: lookup.data.providerTransactionId,
          failureCode: lookup.data.failureReason?.failureCode,
          failureMessage: lookup.data.failureReason?.failureMessage,
        });
      }
      res.status(200).json({ received: true });
    } catch (error) {
      console.error("[pawaPay] Échec du traitement du callback payout", error);
      res.status(500).json({ error: "Impossible de traiter le callback payout." });
    }
  });
}
