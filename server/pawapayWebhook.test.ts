import express from "express";
import { type AddressInfo } from "node:net";
import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({
  getPawaPaymentByDepositId: vi.fn(),
  applyPawaPaymentStatus: vi.fn(),
  applyAssociationSubscriptionStatus: vi.fn(),
  applyCollectionWithdrawalStatus: vi.fn(),
}));
vi.mock("./pawapay", () => ({ getPawaPayDeposit: vi.fn(), getPawaPayPayout: vi.fn() }));

import * as db from "./db";
import * as pawapay from "./pawapay";
import { registerPawaPayWebhook } from "./pawapayWebhook";

async function withWebhookServer(run: (baseUrl: string) => Promise<void>) {
  const app = express();
  app.use(express.json());
  registerPawaPayWebhook(app);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const listening = app.listen(0, () => resolve(listening));
  });
  const { port } = server.address() as AddressInfo;
  try {
    await run(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

describe("callbacks pawaPay", () => {
  it("réconcilie un payout finalisé reçu sur le handler HTTP", async () => {
    const payoutId = "00000000-0000-4000-8000-000000000991";
    vi.mocked(pawapay.getPawaPayPayout).mockResolvedValue({ status: "FOUND", data: { payoutId, status: "COMPLETED", providerTransactionId: "mtn-sandbox-payout" } });
    vi.mocked(db.applyCollectionWithdrawalStatus).mockResolvedValue({ payoutId, status: "completed" } as never);

    await withWebhookServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/pawapay/payout-callback`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ payoutId }) });
      await expect(response.json()).resolves.toEqual({ received: true });
      expect(response.status).toBe(200);
    });

    expect(pawapay.getPawaPayPayout).toHaveBeenCalledWith(payoutId);
    expect(db.applyCollectionWithdrawalStatus).toHaveBeenCalledWith(expect.objectContaining({ payoutId, providerStatus: "COMPLETED", providerTransactionId: "mtn-sandbox-payout" }));
  });

  it("réconcilie un dépôt finalisé reçu sur le handler HTTP", async () => {
    const depositId = "00000000-0000-4000-8000-000000000992";
    vi.mocked(pawapay.getPawaPayDeposit).mockResolvedValue({ status: "FOUND", data: { depositId, status: "COMPLETED", providerTransactionId: "mtn-sandbox-deposit" } });
    vi.mocked(db.getPawaPaymentByDepositId).mockResolvedValue({ depositId } as never);
    vi.mocked(db.applyPawaPaymentStatus).mockResolvedValue({ depositId, status: "completed" } as never);

    await withWebhookServer(async (baseUrl) => {
      const response = await fetch(`${baseUrl}/api/pawapay/callback`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ depositId }) });
      await expect(response.json()).resolves.toEqual({ received: true });
      expect(response.status).toBe(200);
    });

    expect(pawapay.getPawaPayDeposit).toHaveBeenCalledWith(depositId);
    expect(db.applyPawaPaymentStatus).toHaveBeenCalledWith(expect.objectContaining({ depositId, providerStatus: "COMPLETED", providerTransactionId: "mtn-sandbox-deposit" }));
  });
});
