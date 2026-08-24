import { describe, expect, it } from "vitest";
import { calculateWithdrawableBalance, canRequestWithdrawal } from "@shared/withdrawals";

describe("solde de retrait Mobile Money", () => {
  const now = new Date("2026-08-14T12:00:00.000Z");

  it("rend immédiatement disponible chaque contribution confirmée et déduit la commission", () => {
    expect(calculateWithdrawableBalance({
      now,
      contributions: [
        { amount: 100_000, commissionPercent: 3, completedAt: new Date("2026-08-13T11:59:59.000Z") },
        { amount: 20_000, commissionPercent: 0, completedAt: new Date("2026-08-14T10:00:00.000Z") },
      ],
      withdrawals: [],
    })).toBe(117_000);
  });

  it("réserve les retraits en contrôle, en traitement et terminés", () => {
    expect(calculateWithdrawableBalance({
      now,
      contributions: [{ amount: 100_000, commissionPercent: 0, completedAt: new Date("2026-08-13T10:00:00.000Z") }],
      withdrawals: [
        { amount: 30_000, payoutFeeAmount: 500, status: "pending_review" },
        { amount: 10_000, payoutFeeAmount: 0, status: "failed" },
      ],
    })).toBe(69_500);
  });

  it("bloque une demande tant que la destination n’est pas vérifiée ou que le solde est insuffisant", () => {
    expect(canRequestWithdrawal({ amount: 10_000, payoutFeeAmount: 0, availableBalance: 50_000, destinationVerified: false }).ok).toBe(false);
    expect(canRequestWithdrawal({ amount: 60_000, payoutFeeAmount: 0, availableBalance: 50_000, destinationVerified: true }).ok).toBe(false);
    expect(canRequestWithdrawal({ amount: 45_000, payoutFeeAmount: 500, availableBalance: 50_000, destinationVerified: true })).toEqual({ ok: true });
  });
});
