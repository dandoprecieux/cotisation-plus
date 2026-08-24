import { describe, expect, it, vi } from "vitest";

vi.mock("./db", () => ({
  getAdminOverview: vi.fn(),
  getAdminAnalytics: vi.fn(),
  getAdminCollections: vi.fn(),
  getAdminRecentContributions: vi.fn(),
  getAdminPendingTestimonials: vi.fn(),
  getAdminCollectionWithdrawals: vi.fn(),
  getAdminMobileMoneyDestinations: vi.fn(),
  verifyMobileMoneyDestination: vi.fn(),
}));

import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

function context(role: "admin" | "user"): TrpcContext {
  return {
    user: { id: 1, openId: "admin-test", name: "Administrateur", email: "admin@example.com", loginMethod: "manus", role, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() },
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("routes administration", () => {
  it("refuse les statistiques globales à un compte organisateur", async () => {
    const caller = appRouter.createCaller(context("user"));
    await expect(caller.admin.overview()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("expose la synthèse uniquement à un administrateur", async () => {
    vi.mocked(db.getAdminOverview).mockResolvedValue({ userCount: 9, collectionCount: 6, activeCollectionCount: 4, contributionCount: 42, collectedVolume: 735000, pendingTestimonialCount: 2 });
    const caller = appRouter.createCaller(context("admin"));
    await expect(caller.admin.overview()).resolves.toMatchObject({ collectionCount: 6, collectedVolume: 735000 });
    expect(db.getAdminOverview).toHaveBeenCalledOnce();
  });

  it("protège les séries financières et transmet la période demandée", async () => {
    vi.mocked(db.getAdminAnalytics).mockResolvedValue({ period: "30d", revenueEstimate: 9000, volume: 300000, orders: 12, collectionsCreated: 2, averageOrder: 25000, changes: { revenueEstimate: 12, volume: 12, orders: 0 }, series: [], currentMonth: { volume: 300000, orders: 12 }, yearToDate: { volume: 735000, orders: 42 } } as never);
    const caller = appRouter.createCaller(context("admin"));
    await expect(caller.admin.analytics({ period: "30d" })).resolves.toMatchObject({ volume: 300000 });
    expect(db.getAdminAnalytics).toHaveBeenCalledWith("30d");
  });

  it("permet à un administrateur de vérifier une destination Mobile Money en attente", async () => {
    vi.mocked(db.getAdminMobileMoneyDestinations).mockResolvedValue([{ id: 4, userId: 7, provider: "MTN_MOMO_CIV", phoneNumber: "2250503456789", currency: "XOF", status: "pending" }] as never);
    vi.mocked(db.verifyMobileMoneyDestination).mockResolvedValue({ id: 4, status: "verified" } as never);
    const caller = appRouter.createCaller(context("admin"));

    await expect(caller.admin.mobileMoneyDestinations()).resolves.toHaveLength(1);
    await expect(caller.admin.verifyMobileMoneyDestination({ destinationId: 4 })).resolves.toMatchObject({ status: "verified" });
    expect(db.verifyMobileMoneyDestination).toHaveBeenCalledWith(4);
  });
});
