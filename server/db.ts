import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  associationSubscriptions,
  collections,
  contributions,
  InsertCollection,
  InsertContribution,
  InsertOrganizerSettings,
  InsertTestimonial,
  InsertUser,
  collectionWithdrawals,
  mobileMoneyDestinations,
  organizerSettings,
  pawaPayments,
  testimonials,
  users,
} from "../drizzle/schema";
import { ENV } from './_core/env';
import { calculateWithdrawableBalance } from "../shared/withdrawals";

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
      lastSignedIn: user.lastSignedIn ?? new Date(),
    };
    const updateSet: Record<string, unknown> = {
      lastSignedIn: values.lastSignedIn,
    };

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export async function getOrganizerSettings(userId: number) {
  const db = await getDb();
  const fallback = { userId, showContributorList: true, showContributionMessages: true };
  if (!db) return fallback;

  const rows = await db.select().from(organizerSettings).where(eq(organizerSettings.userId, userId)).limit(1);
  return rows[0] ?? fallback;
}

export async function saveOrganizerSettings(settings: Pick<InsertOrganizerSettings, "userId" | "showContributorList" | "showContributionMessages">) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");

  await db.insert(organizerSettings).values(settings).onDuplicateKeyUpdate({
    set: {
      showContributorList: settings.showContributorList,
      showContributionMessages: settings.showContributionMessages,
    },
  });
  return getOrganizerSettings(settings.userId);
}

export async function createTestimonial(testimonial: Pick<InsertTestimonial, "userId" | "rating" | "message">) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  const result = await db.insert(testimonials).values({ ...testimonial, status: "pending" });
  return result[0].insertId;
}

export async function getPublishedTestimonials() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(testimonials).where(eq(testimonials.status, "published")).orderBy(desc(testimonials.createdAt)).limit(6);
}

export async function getAdminOverview() {
  const db = await getDb();
  const fallback = { userCount: 0, collectionCount: 0, activeCollectionCount: 0, contributionCount: 0, collectedVolume: 0, pendingTestimonialCount: 0 };
  if (!db) return fallback;

  const [userRows, collectionRows, contributionRows, pendingRows] = await Promise.all([
    db.select({ count: sql<number>`COUNT(*)` }).from(users),
    db.select({ count: sql<number>`COUNT(*)`, activeCount: sql<number>`SUM(CASE WHEN ${collections.status} = 'active' THEN 1 ELSE 0 END)` }).from(collections),
    db.select({ count: sql<number>`COUNT(*)`, volume: sql<number>`COALESCE(SUM(${contributions.amount}), 0)` }).from(contributions),
    db.select({ count: sql<number>`COUNT(*)` }).from(testimonials).where(eq(testimonials.status, "pending")),
  ]);

  return {
    userCount: Number(userRows[0]?.count ?? 0),
    collectionCount: Number(collectionRows[0]?.count ?? 0),
    activeCollectionCount: Number(collectionRows[0]?.activeCount ?? 0),
    contributionCount: Number(contributionRows[0]?.count ?? 0),
    collectedVolume: Number(contributionRows[0]?.volume ?? 0),
    pendingTestimonialCount: Number(pendingRows[0]?.count ?? 0),
  };
}

export type AdminAnalyticsPeriod = "7d" | "30d" | "year";

function percentageChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round(((current - previous) / previous) * 100);
}

export function calculateCommissionRevenue(rows: Array<{ amount: number; commissionPercent: number }>) {
  return rows.reduce((total, row) => total + Math.round(Number(row.amount) * Number(row.commissionPercent) / 100), 0);
}

export async function getAdminAnalytics(period: AdminAnalyticsPeriod) {
  const db = await getDb();
  const now = new Date();
  const end = new Date(now);
  const isYear = period === "year";
  const dayCount = period === "7d" ? 7 : 30;
  const start = isYear ? new Date(now.getFullYear(), 0, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - (dayCount - 1));
  start.setHours(0, 0, 0, 0);
  const previousStart = isYear ? new Date(now.getFullYear() - 1, 0, 1) : new Date(start.getFullYear(), start.getMonth(), start.getDate() - dayCount);
  const bucketCount = isYear ? now.getMonth() + 1 : dayCount;
  const bucketKey = (date: Date) => isYear ? `${date.getFullYear()}-${date.getMonth()}` : date.toISOString().slice(0, 10);
  const bucketLabel = (date: Date) => new Intl.DateTimeFormat("fr-FR", isYear ? { month: "short" } : { day: "2-digit", month: "short" }).format(date);

  if (!db) return { period, revenueEstimate: 0, volume: 0, orders: 0, collectionsCreated: 0, averageOrder: 0, changes: { revenueEstimate: 0, volume: 0, orders: 0 }, series: Array.from({ length: bucketCount }, (_, index) => ({ label: String(index + 1), volume: 0, orders: 0 })), currentMonth: { volume: 0, orders: 0 }, yearToDate: { volume: 0, orders: 0 } };

  const [currentContributions, previousContributions, currentCollections, monthContributions, yearContributions] = await Promise.all([
    db.select({ amount: contributions.amount, createdAt: contributions.createdAt, commissionPercent: contributions.commissionPercent }).from(contributions).where(and(gte(contributions.createdAt, start), lt(contributions.createdAt, end))),
    db.select({ amount: contributions.amount, commissionPercent: contributions.commissionPercent }).from(contributions).where(and(gte(contributions.createdAt, previousStart), lt(contributions.createdAt, start))),
    db.select({ count: sql<number>`COUNT(*)` }).from(collections).where(and(gte(collections.createdAt, start), lt(collections.createdAt, end))),
    db.select({ amount: contributions.amount }).from(contributions).where(and(gte(contributions.createdAt, new Date(now.getFullYear(), now.getMonth(), 1)), lt(contributions.createdAt, end))),
    db.select({ amount: contributions.amount }).from(contributions).where(and(gte(contributions.createdAt, new Date(now.getFullYear(), 0, 1)), lt(contributions.createdAt, end))),
  ]);
  const volume = currentContributions.reduce((total, row) => total + Number(row.amount), 0);
  const previousVolume = previousContributions.reduce((total, row) => total + Number(row.amount), 0);
  const orders = currentContributions.length;
  const previousOrders = previousContributions.length;
  const revenueEstimate = calculateCommissionRevenue(currentContributions);
  const previousRevenue = calculateCommissionRevenue(previousContributions);
  const buckets = new Map<string, { label: string; volume: number; orders: number }>();
  for (let index = 0; index < bucketCount; index++) {
    const bucketDate = isYear ? new Date(now.getFullYear(), index, 1) : new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    buckets.set(bucketKey(bucketDate), { label: bucketLabel(bucketDate), volume: 0, orders: 0 });
  }
  currentContributions.forEach((row) => {
    const bucket = buckets.get(bucketKey(new Date(row.createdAt)));
    if (bucket) { bucket.volume += Number(row.amount); bucket.orders += 1; }
  });
  const monthlyVolume = monthContributions.reduce((total, row) => total + Number(row.amount), 0);
  const yearlyVolume = yearContributions.reduce((total, row) => total + Number(row.amount), 0);
  return { period, revenueEstimate, volume, orders, collectionsCreated: Number(currentCollections[0]?.count ?? 0), averageOrder: orders ? Math.round(volume / orders) : 0, changes: { revenueEstimate: percentageChange(revenueEstimate, previousRevenue), volume: percentageChange(volume, previousVolume), orders: percentageChange(orders, previousOrders) }, series: Array.from(buckets.values()), currentMonth: { volume: monthlyVolume, orders: monthContributions.length }, yearToDate: { volume: yearlyVolume, orders: yearContributions.length } };
}

export async function getAdminCollections(limit = 12) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db
    .select({
      id: collections.id,
      slug: collections.slug,
      title: collections.title,
      eventType: collections.eventType,
      customEventType: collections.customEventType,
      goalAmount: collections.goalAmount,
      status: collections.status,
      createdAt: collections.createdAt,
      organizerName: users.name,
      organizerEmail: users.email,
    })
    .from(collections)
    .leftJoin(users, eq(collections.organizerId, users.id))
    .orderBy(desc(collections.createdAt))
    .limit(limit);
  return Promise.all(rows.map(async (row) => ({ ...row, ...(await getCollectionSummary(row.id)) })));
}

export async function getAdminRecentContributions(limit = 12) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ id: contributions.id, amount: contributions.amount, contributorName: contributions.contributorName, createdAt: contributions.createdAt, collectionTitle: collections.title, collectionSlug: collections.slug })
    .from(contributions)
    .innerJoin(collections, eq(contributions.collectionId, collections.id))
    .orderBy(desc(contributions.createdAt))
    .limit(limit);
}

export async function getAdminPendingTestimonials(limit = 12) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({ id: testimonials.id, rating: testimonials.rating, message: testimonials.message, createdAt: testimonials.createdAt, userName: users.name, userEmail: users.email })
    .from(testimonials)
    .leftJoin(users, eq(testimonials.userId, users.id))
    .where(eq(testimonials.status, "pending"))
    .orderBy(desc(testimonials.createdAt))
    .limit(limit);
}

export async function getCollectionBySlug(slug: string) {
  const db = await getDb();
  if (!db) return undefined;

  const rows = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  return rows[0];
}

export async function createCollection(collection: InsertCollection) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");

  const result = await db.insert(collections).values(collection);
  return result[0].insertId;
}

export async function updateCollectionDetails(collectionId: number, input: { title: string; description: string; goalAmount: number; deadline: Date | null }) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  await db.update(collections).set(input).where(eq(collections.id, collectionId));
  const rows = await db.select().from(collections).where(eq(collections.id, collectionId)).limit(1);
  return rows[0];
}

export async function setCollectionStatus(collectionId: number, status: "active" | "closed") {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  await db.update(collections).set({ status }).where(eq(collections.id, collectionId));
  const rows = await db.select().from(collections).where(eq(collections.id, collectionId)).limit(1);
  return rows[0];
}

export async function deleteCollectionWithoutFinancialActivity(collectionId: number) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  return db.transaction(async (tx) => {
    const [paymentRows, contributionRows, withdrawalRows] = await Promise.all([
      tx.select({ count: sql<number>`COUNT(*)` }).from(pawaPayments).where(eq(pawaPayments.collectionId, collectionId)),
      tx.select({ count: sql<number>`COUNT(*)` }).from(contributions).where(eq(contributions.collectionId, collectionId)),
      tx.select({ count: sql<number>`COUNT(*)` }).from(collectionWithdrawals).where(eq(collectionWithdrawals.collectionId, collectionId)),
    ]);
    const paymentCount = Number(paymentRows[0]?.count ?? 0);
    const contributionCount = Number(contributionRows[0]?.count ?? 0);
    const withdrawalCount = Number(withdrawalRows[0]?.count ?? 0);
    if (paymentCount || contributionCount || withdrawalCount) return { deleted: false, paymentCount, contributionCount, withdrawalCount };
    await tx.delete(collections).where(eq(collections.id, collectionId));
    return { deleted: true, paymentCount: 0, contributionCount: 0, withdrawalCount: 0 };
  });
}

export async function createContribution(contribution: InsertContribution) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");

  const result = await db.insert(contributions).values(contribution);
  return result[0].insertId;
}

export async function getMobileMoneyDestinationsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(mobileMoneyDestinations).where(eq(mobileMoneyDestinations.userId, userId)).orderBy(desc(mobileMoneyDestinations.createdAt));
}

export async function createMobileMoneyDestination(destination: {
  userId: number;
  country: string;
  currency: string;
  provider: string;
  phoneNumber: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  const result = await db.insert(mobileMoneyDestinations).values({ ...destination, status: "verified", verifiedAt: new Date() });
  const rows = await db.select().from(mobileMoneyDestinations).where(eq(mobileMoneyDestinations.id, Number(result[0].insertId))).limit(1);
  return rows[0];
}

export async function getMobileMoneyDestinationForUser(destinationId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(mobileMoneyDestinations).where(and(eq(mobileMoneyDestinations.id, destinationId), eq(mobileMoneyDestinations.userId, userId))).limit(1);
  return rows[0];
}

export async function verifyMobileMoneyDestination(destinationId: number) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  await db.update(mobileMoneyDestinations).set({ status: "verified", verifiedAt: new Date() }).where(eq(mobileMoneyDestinations.id, destinationId));
  const rows = await db.select().from(mobileMoneyDestinations).where(eq(mobileMoneyDestinations.id, destinationId)).limit(1);
  return rows[0];
}

export async function getAdminMobileMoneyDestinations() {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: mobileMoneyDestinations.id,
    userId: mobileMoneyDestinations.userId,
    country: mobileMoneyDestinations.country,
    currency: mobileMoneyDestinations.currency,
    provider: mobileMoneyDestinations.provider,
    phoneNumber: mobileMoneyDestinations.phoneNumber,
    status: mobileMoneyDestinations.status,
    createdAt: mobileMoneyDestinations.createdAt,
    verifiedAt: mobileMoneyDestinations.verifiedAt,
    organizerName: users.name,
    organizerEmail: users.email,
  }).from(mobileMoneyDestinations)
    .innerJoin(users, eq(mobileMoneyDestinations.userId, users.id))
    .orderBy(desc(mobileMoneyDestinations.createdAt))
    .limit(100);
}

export async function getCollectionWithdrawals(collectionId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.collectionId, collectionId)).orderBy(desc(collectionWithdrawals.requestedAt));
}

export async function getAdminCollectionWithdrawals() {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: collectionWithdrawals.id,
    payoutId: collectionWithdrawals.payoutId,
    amount: collectionWithdrawals.amount,
    payoutFeeAmount: collectionWithdrawals.payoutFeeAmount,
    currency: collectionWithdrawals.currency,
    country: collectionWithdrawals.country,
    provider: collectionWithdrawals.provider,
    status: collectionWithdrawals.status,
    providerStatus: collectionWithdrawals.providerStatus,
    failureCode: collectionWithdrawals.failureCode,
    failureMessage: collectionWithdrawals.failureMessage,
    createdAt: collectionWithdrawals.createdAt,
    collectionTitle: collections.title,
    collectionSlug: collections.slug,
    organizerName: users.name,
    organizerEmail: users.email,
    destinationStatus: mobileMoneyDestinations.status,
    destinationPhoneNumber: mobileMoneyDestinations.phoneNumber,
  }).from(collectionWithdrawals)
    .innerJoin(collections, eq(collectionWithdrawals.collectionId, collections.id))
    .innerJoin(users, eq(collectionWithdrawals.organizerId, users.id))
    .innerJoin(mobileMoneyDestinations, eq(collectionWithdrawals.destinationId, mobileMoneyDestinations.id))
    .orderBy(desc(collectionWithdrawals.createdAt))
    .limit(100);
}

export async function getCollectionWithdrawableBalance(collectionId: number, now = new Date()) {
  const availability = await getCollectionWithdrawalAvailability(collectionId, now);
  return availability.availableBalance;
}

export async function getCollectionWithdrawalAvailability(collectionId: number, now = new Date()) {
  const db = await getDb();
  if (!db) return { availableBalance: 0, grossConfirmedAmount: 0, platformCommissionAmount: 0, reservedWithdrawalAmount: 0, safetyHoldAmount: 0, safetyHoldCount: 0, nextAvailableAt: null as Date | null };
  const [paymentRows, withdrawalRows] = await Promise.all([
    db.select({ amount: contributions.amount, commissionPercent: contributions.commissionPercent, completedAt: pawaPayments.completedAt })
      .from(contributions)
      .innerJoin(pawaPayments, eq(contributions.paymentId, pawaPayments.depositId))
      .where(eq(contributions.collectionId, collectionId)),
    getCollectionWithdrawals(collectionId),
  ]);
  const grossConfirmedAmount = paymentRows.reduce((total, payment) => payment.completedAt ? total + payment.amount : total, 0);
  const platformCommissionAmount = paymentRows.reduce((total, payment) => payment.completedAt ? total + Math.round(payment.amount * payment.commissionPercent / 100) : total, 0);
  const reservedWithdrawalAmount = withdrawalRows
    .filter((withdrawal) => ["pending_review", "accepted", "processing", "completed"].includes(withdrawal.status))
    .reduce((total, withdrawal) => total + withdrawal.amount + withdrawal.payoutFeeAmount, 0);
  return {
    availableBalance: calculateWithdrawableBalance({ contributions: paymentRows, withdrawals: withdrawalRows, now }),
    grossConfirmedAmount,
    platformCommissionAmount,
    reservedWithdrawalAmount,
    safetyHoldAmount: 0,
    safetyHoldCount: 0,
    nextAvailableAt: null as Date | null,
  };
}

export async function createCollectionWithdrawal(input: {
  collectionId: number;
  organizerId: number;
  destinationId: number;
  payoutId: string;
  amount: number;
  payoutFeeAmount: number;
  currency: string;
  country: string;
  provider: string;
  phoneNumber: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  await db.insert(collectionWithdrawals).values({ ...input, status: "pending_review", providerStatus: "NOT_INITIATED" });
  const rows = await db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.payoutId, input.payoutId)).limit(1);
  return rows[0];
}

export async function getCollectionWithdrawalByPayoutId(payoutId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.payoutId, payoutId)).limit(1);
  return rows[0];
}

export async function getCollectionWithdrawalById(withdrawalId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.id, withdrawalId)).limit(1);
  return rows[0];
}

export async function applyCollectionWithdrawalStatus(input: {
  payoutId: string;
  providerStatus: string;
  providerTransactionId?: string | null;
  failureCode?: string | null;
  failureMessage?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  const withdrawal = await getCollectionWithdrawalByPayoutId(input.payoutId);
  if (!withdrawal || withdrawal.status === "completed") return withdrawal;
  const isCompleted = input.providerStatus === "COMPLETED";
  const isFailed = input.providerStatus === "FAILED" || input.providerStatus === "REJECTED";
  const status = isCompleted ? "completed" : isFailed ? "failed" : "processing";
  await db.update(collectionWithdrawals).set({
    status,
    providerStatus: input.providerStatus,
    providerTransactionId: input.providerTransactionId ?? null,
    failureCode: input.failureCode ?? null,
    failureMessage: input.failureMessage ?? null,
    acceptedAt: withdrawal.acceptedAt ?? new Date(),
    completedAt: isCompleted ? new Date() : null,
  }).where(eq(collectionWithdrawals.payoutId, input.payoutId));
  return getCollectionWithdrawalByPayoutId(input.payoutId);
}

export async function createPawaPayment(payment: {
  depositId: string;
  collectionId: number;
  amount: number;
  commissionPercent: number;
  sourceAmount?: number | null;
  sourceCurrency?: string | null;
  exchangeRateToXof?: string | null;
  exchangeQuotedAt?: Date | null;
  contributorName: string;
  message: string | null;
  phoneNumber: string;
  provider: string;
  country: string;
  currency: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  await db.insert(pawaPayments).values({ ...payment, status: "pending", providerStatus: "CREATED" });
  return getPawaPaymentByDepositId(payment.depositId);
}

export async function getPawaPaymentByDepositId(depositId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(pawaPayments).where(eq(pawaPayments.depositId, depositId)).limit(1);
  return rows[0];
}

export async function applyPawaPaymentStatus(input: {
  depositId: string;
  providerStatus: string;
  providerTransactionId?: string | null;
  failureCode?: string | null;
  failureMessage?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  const payment = await getPawaPaymentByDepositId(input.depositId);
  if (!payment || payment.status === "completed") return payment;

  const isCompleted = input.providerStatus === "COMPLETED";
  const isFailed = input.providerStatus === "FAILED" || input.providerStatus === "REJECTED";
  const status = isCompleted ? "completed" : isFailed ? "failed" : "pending";
  await db.transaction(async (tx) => {
    await tx.update(pawaPayments).set({
      status,
      providerStatus: input.providerStatus,
      providerTransactionId: input.providerTransactionId ?? null,
      failureCode: input.failureCode ?? null,
      failureMessage: input.failureMessage ?? null,
      completedAt: isCompleted ? new Date() : null,
    }).where(eq(pawaPayments.depositId, input.depositId));
    if (isCompleted) {
      await tx.insert(contributions).values({
        collectionId: payment.collectionId,
        amount: payment.amount,
        commissionPercent: payment.commissionPercent,
        sourceAmount: payment.sourceAmount,
        sourceCurrency: payment.sourceCurrency,
        exchangeRateToXof: payment.exchangeRateToXof,
        exchangeQuotedAt: payment.exchangeQuotedAt,
        contributorName: payment.contributorName,
        message: payment.message,
        paymentId: payment.depositId,
      }).onDuplicateKeyUpdate({ set: { paymentId: payment.depositId } });
    }
  });
  return getPawaPaymentByDepositId(input.depositId);
}

export async function createAssociationSubscription(subscription: {
  userId: number;
  depositId: string;
  amount: number;
  phoneNumber: string;
  provider: string;
  country: string;
  currency: string;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  await db.insert(associationSubscriptions).values({ ...subscription, status: "pending", providerStatus: "CREATED" });
  return getAssociationSubscriptionByDepositId(subscription.depositId);
}

export async function getAssociationSubscriptionByDepositId(depositId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.depositId, depositId)).limit(1);
  return rows[0];
}

export async function getLatestAssociationSubscriptionForUser(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const rows = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.userId, userId)).orderBy(desc(associationSubscriptions.createdAt)).limit(1);
  return rows[0];
}

export async function getActiveAssociationSubscriptionForUser(userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const now = Date.now();
  const rows = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.userId, userId)).orderBy(desc(associationSubscriptions.endsAt));
  return rows.find((subscription) => subscription.status === "active" && subscription.endsAt && subscription.endsAt.getTime() > now);
}

export function calculateAssociationSubscriptionWindow(now: Date, subscriptions: Array<{ status: string; endsAt: Date | null }>) {
  const activeEnd = subscriptions
    .filter((item) => item.status === "active" && item.endsAt && item.endsAt.getTime() > now.getTime())
    .map((item) => item.endsAt as Date)
    .sort((left, right) => right.getTime() - left.getTime())[0];
  const startsAt = activeEnd ?? now;
  const endsAt = new Date(startsAt);
  endsAt.setMonth(endsAt.getMonth() + 1);
  return { startsAt, endsAt };
}

export async function applyAssociationSubscriptionStatus(input: {
  depositId: string;
  providerStatus: string;
  providerTransactionId?: string | null;
  failureCode?: string | null;
  failureMessage?: string | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("La base de données est indisponible.");
  const subscription = await getAssociationSubscriptionByDepositId(input.depositId);
  if (!subscription || subscription.status === "active") return subscription;

  const isCompleted = input.providerStatus === "COMPLETED";
  const isFailed = input.providerStatus === "FAILED" || input.providerStatus === "REJECTED";
  const status = isCompleted ? "active" : isFailed ? "failed" : "pending";
  const now = new Date();
  let startsAt: Date | null = null;
  let endsAt: Date | null = null;

  if (isCompleted) {
    const subscriptions = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.userId, subscription.userId));
    ({ startsAt, endsAt } = calculateAssociationSubscriptionWindow(now, subscriptions));
  }

  await db.transaction(async (tx) => {
    await tx.update(associationSubscriptions).set({
      status,
      providerStatus: input.providerStatus,
      providerTransactionId: input.providerTransactionId ?? null,
      failureCode: input.failureCode ?? null,
      failureMessage: input.failureMessage ?? null,
      startsAt,
      endsAt,
      activatedAt: isCompleted ? now : null,
    }).where(eq(associationSubscriptions.depositId, input.depositId));
  });
  return getAssociationSubscriptionByDepositId(input.depositId);
}

export async function getCollectionSummary(collectionId: number) {
  const db = await getDb();
  if (!db) return { totalCollected: 0, contributorCount: 0 };

  const rows = await db
    .select({
      totalCollected: sql<number>`COALESCE(SUM(${contributions.amount}), 0)`,
      contributorCount: sql<number>`COUNT(${contributions.id})`,
    })
    .from(contributions)
    .where(eq(contributions.collectionId, collectionId));

  return {
    totalCollected: Number(rows[0]?.totalCollected ?? 0),
    contributorCount: Number(rows[0]?.contributorCount ?? 0),
  };
}

export async function getOrganizerCollections(organizerId: number) {
  const db = await getDb();
  if (!db) return [];

  const rows = await db
    .select()
    .from(collections)
    .where(eq(collections.organizerId, organizerId))
    .orderBy(desc(collections.createdAt));

  return Promise.all(
    rows.map(async (collection) => ({
      ...collection,
      ...(await getCollectionSummary(collection.id)),
    })),
  );
}

export async function getContributionsForCollection(collectionId: number, limit?: number) {
  const db = await getDb();
  if (!db) return [];

  const query = db
    .select()
    .from(contributions)
    .where(eq(contributions.collectionId, collectionId))
    .orderBy(desc(contributions.createdAt));

  return limit ? query.limit(limit) : query;
}
