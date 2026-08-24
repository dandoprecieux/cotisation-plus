import { describe, expect, it } from "vitest";
import { calculateAssociationSubscriptionWindow, calculateCommissionRevenue } from "./db";

describe("audit des règles tarifaires", () => {
  it("calcule 3 % pour une collecte gratuite et 0 % pour une collecte Association", () => {
    expect(calculateCommissionRevenue([
      { amount: 100_000, commissionPercent: 3 },
      { amount: 200_000, commissionPercent: 0 },
    ])).toBe(3_000);
  });

  it("ouvre un mois à partir de maintenant sans offre Association active", () => {
    const now = new Date("2026-08-14T12:00:00.000Z");
    const window = calculateAssociationSubscriptionWindow(now, []);
    expect(window.startsAt).toEqual(now);
    expect(window.endsAt).toEqual(new Date("2026-09-14T12:00:00.000Z"));
  });

  it("prolonge un mois après l’échéance active au lieu de supprimer les jours restants", () => {
    const now = new Date("2026-08-14T12:00:00.000Z");
    const window = calculateAssociationSubscriptionWindow(now, [{ status: "active", endsAt: new Date("2026-09-02T12:00:00.000Z") }]);
    expect(window.startsAt).toEqual(new Date("2026-09-02T12:00:00.000Z"));
    expect(window.endsAt).toEqual(new Date("2026-10-02T12:00:00.000Z"));
  });
});
