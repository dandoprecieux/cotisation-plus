// server/_core/index.ts
import "dotenv/config";
import express2 from "express";
import cors from "cors";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "app_session_id";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var OAUTH_STATE_COOKIE = "__Host-oauth_state";
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/_core/oauth.ts
import { parse as parseCookieHeader2 } from "cookie";

// server/db.ts
import { and, desc, eq, gte, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";

// drizzle/schema.ts
import { boolean, decimal, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var organizerSettings = mysqlTable("organizerSettings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  showContributorList: boolean("showContributorList").default(true).notNull(),
  showContributionMessages: boolean("showContributionMessages").default(true).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var testimonials = mysqlTable("testimonials", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  rating: int("rating").notNull(),
  message: text("message").notNull(),
  status: mysqlEnum("status", ["pending", "published", "rejected"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var collections = mysqlTable("collections", {
  id: int("id").autoincrement().primaryKey(),
  organizerId: int("organizerId").notNull().references(() => users.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 96 }).notNull().unique(),
  title: varchar("title", { length: 160 }).notNull(),
  description: text("description").notNull(),
  eventType: mysqlEnum("eventType", ["obseques", "mariage", "bapteme", "dot", "tontine", "autre"]).notNull(),
  customEventType: varchar("customEventType", { length: 100 }),
  goalAmount: int("goalAmount").notNull(),
  commissionPercent: int("commissionPercent").default(3).notNull(),
  deadline: timestamp("deadline"),
  photoUrl: varchar("photoUrl", { length: 1024 }),
  status: mysqlEnum("status", ["active", "closed"]).default("active").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var contributions = mysqlTable("contributions", {
  id: int("id").autoincrement().primaryKey(),
  collectionId: int("collectionId").notNull().references(() => collections.id, { onDelete: "cascade" }),
  amount: int("amount").notNull(),
  commissionPercent: int("commissionPercent").default(3).notNull(),
  sourceAmount: int("sourceAmount"),
  sourceCurrency: varchar("sourceCurrency", { length: 3 }),
  exchangeRateToXof: decimal("exchangeRateToXof", { precision: 18, scale: 8 }),
  exchangeQuotedAt: timestamp("exchangeQuotedAt"),
  contributorName: varchar("contributorName", { length: 120 }).notNull(),
  message: text("message"),
  paymentId: varchar("paymentId", { length: 36 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var pawaPayments = mysqlTable("pawaPayments", {
  id: int("id").autoincrement().primaryKey(),
  depositId: varchar("depositId", { length: 36 }).notNull().unique(),
  collectionId: int("collectionId").notNull().references(() => collections.id, { onDelete: "cascade" }),
  amount: int("amount").notNull(),
  commissionPercent: int("commissionPercent").default(3).notNull(),
  sourceAmount: int("sourceAmount"),
  sourceCurrency: varchar("sourceCurrency", { length: 3 }),
  exchangeRateToXof: decimal("exchangeRateToXof", { precision: 18, scale: 8 }),
  exchangeQuotedAt: timestamp("exchangeQuotedAt"),
  contributorName: varchar("contributorName", { length: 120 }).notNull(),
  message: text("message"),
  phoneNumber: varchar("phoneNumber", { length: 24 }).notNull(),
  provider: varchar("provider", { length: 64 }).notNull(),
  country: varchar("country", { length: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: mysqlEnum("status", ["pending", "completed", "failed"]).default("pending").notNull(),
  providerStatus: varchar("providerStatus", { length: 64 }).notNull(),
  providerTransactionId: varchar("providerTransactionId", { length: 160 }),
  failureCode: varchar("failureCode", { length: 120 }),
  failureMessage: text("failureMessage"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var associationSubscriptions = mysqlTable("associationSubscriptions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  depositId: varchar("depositId", { length: 36 }).notNull().unique(),
  amount: int("amount").notNull(),
  phoneNumber: varchar("phoneNumber", { length: 24 }).notNull(),
  provider: varchar("provider", { length: 64 }).notNull(),
  country: varchar("country", { length: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  status: mysqlEnum("status", ["pending", "active", "failed"]).default("pending").notNull(),
  providerStatus: varchar("providerStatus", { length: 64 }).notNull(),
  providerTransactionId: varchar("providerTransactionId", { length: 160 }),
  failureCode: varchar("failureCode", { length: 120 }),
  failureMessage: text("failureMessage"),
  startsAt: timestamp("startsAt"),
  endsAt: timestamp("endsAt"),
  activatedAt: timestamp("activatedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var mobileMoneyDestinations = mysqlTable("mobileMoneyDestinations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  country: varchar("country", { length: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  provider: varchar("provider", { length: 64 }).notNull(),
  phoneNumber: varchar("phoneNumber", { length: 24 }).notNull(),
  status: mysqlEnum("status", ["pending", "verified", "disabled"]).default("pending").notNull(),
  verifiedAt: timestamp("verifiedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var collectionWithdrawals = mysqlTable("collectionWithdrawals", {
  id: int("id").autoincrement().primaryKey(),
  collectionId: int("collectionId").notNull().references(() => collections.id, { onDelete: "cascade" }),
  organizerId: int("organizerId").notNull().references(() => users.id, { onDelete: "cascade" }),
  destinationId: int("destinationId").notNull().references(() => mobileMoneyDestinations.id, { onDelete: "restrict" }),
  payoutId: varchar("payoutId", { length: 36 }).notNull().unique(),
  amount: int("amount").notNull(),
  payoutFeeAmount: int("payoutFeeAmount").default(0).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  country: varchar("country", { length: 3 }).notNull(),
  provider: varchar("provider", { length: 64 }).notNull(),
  phoneNumber: varchar("phoneNumber", { length: 24 }).notNull(),
  status: mysqlEnum("status", ["pending_review", "accepted", "processing", "completed", "failed", "cancelled"]).default("pending_review").notNull(),
  providerStatus: varchar("providerStatus", { length: 64 }).notNull(),
  providerTransactionId: varchar("providerTransactionId", { length: 160 }),
  failureCode: varchar("failureCode", { length: 120 }),
  failureMessage: text("failureMessage"),
  requestedAt: timestamp("requestedAt").defaultNow().notNull(),
  acceptedAt: timestamp("acceptedAt"),
  completedAt: timestamp("completedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});

// server/_core/env.ts
var REQUIRED_ENV_VARS = [
  "VITE_APP_ID",
  "JWT_SECRET",
  "DATABASE_URL",
  "OAUTH_SERVER_URL",
  "OWNER_OPEN_ID",
  "BUILT_IN_FORGE_API_KEY"
];
function validateEnvVars() {
  const missing = [];
  for (const key of REQUIRED_ENV_VARS) {
    if (!process.env[key] && process.env.NODE_ENV === "production") {
      missing.push(key);
    }
  }
  if (missing.length > 0) {
    console.warn(`[Env] Variables manquantes: ${missing.join(", ")}`);
  }
}
validateEnvVars();
var ENV = {
  appId: process.env.VITE_APP_ID ?? "",
  cookieSecret: process.env.JWT_SECRET ?? "",
  databaseUrl: process.env.DATABASE_URL ?? "",
  oAuthServerUrl: process.env.OAUTH_SERVER_URL ?? "",
  ownerOpenId: process.env.OWNER_OPEN_ID ?? "",
  isProduction: process.env.NODE_ENV === "production",
  forgeApiUrl: process.env.BUILT_IN_FORGE_API_URL ?? "",
  forgeApiKey: process.env.BUILT_IN_FORGE_API_KEY ?? "",
  pawaPayApiToken: process.env.PAWAPAY_API_TOKEN ?? "",
  pawaPayBaseUrl: process.env.PAWAPAY_BASE_URL ?? "https://api.sandbox.pawapay.io",
  exchangeRateApiKey: process.env.EXCHANGERATE_API_KEY ?? ""
};

// shared/withdrawals.ts
var ORGANIZER_PAYOUT_FEE_FCFA = 0;
function commissionAmount(amount, commissionPercent) {
  return Math.round(amount * commissionPercent / 100);
}
function getOrganizerPayoutFeeAmount(input) {
  if (!Number.isInteger(input.amount) || input.amount <= 0) return 0;
  return input.currency === "XOF" ? ORGANIZER_PAYOUT_FEE_FCFA : 0;
}
function calculateWithdrawableBalance(input) {
  const settledContributions = input.contributions.reduce((total, contribution) => {
    if (!contribution.completedAt) return total;
    return total + contribution.amount - commissionAmount(contribution.amount, contribution.commissionPercent);
  }, 0);
  const reservedWithdrawals = input.withdrawals.filter((withdrawal) => ["pending_review", "accepted", "processing", "completed"].includes(withdrawal.status)).reduce((total, withdrawal) => total + withdrawal.amount + withdrawal.payoutFeeAmount, 0);
  return Math.max(0, settledContributions - reservedWithdrawals);
}
function canRequestWithdrawal(input) {
  if (!input.destinationVerified) return { ok: false, reason: "La destination Mobile Money doit \xEAtre v\xE9rifi\xE9e avant le retrait." };
  if (!Number.isInteger(input.amount) || input.amount <= 0) return { ok: false, reason: "Indiquez un montant de retrait valide." };
  if (input.amount + input.payoutFeeAmount > input.availableBalance) return { ok: false, reason: "Le montant demand\xE9 d\xE9passe le solde disponible apr\xE8s frais." };
  return { ok: true };
}

// server/db.ts
var _db = null;
async function getDb() {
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
async function upsertUser(user) {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }
  try {
    const values = {
      openId: user.openId,
      lastSignedIn: user.lastSignedIn ?? /* @__PURE__ */ new Date()
    };
    const updateSet = {
      lastSignedIn: values.lastSignedIn
    };
    const textFields = ["name", "email", "loginMethod"];
    const assignNullable = (field) => {
      const value = user[field];
      if (value === void 0) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };
    textFields.forEach(assignNullable);
    if (user.role !== void 0) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = "admin";
      updateSet.role = "admin";
    }
    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return void 0;
  }
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : void 0;
}
async function getOrganizerSettings(userId) {
  const db = await getDb();
  const fallback = { userId, showContributorList: true, showContributionMessages: true };
  if (!db) return fallback;
  const rows = await db.select().from(organizerSettings).where(eq(organizerSettings.userId, userId)).limit(1);
  return rows[0] ?? fallback;
}
async function saveOrganizerSettings(settings) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.insert(organizerSettings).values(settings).onDuplicateKeyUpdate({
    set: {
      showContributorList: settings.showContributorList,
      showContributionMessages: settings.showContributionMessages
    }
  });
  return getOrganizerSettings(settings.userId);
}
async function createTestimonial(testimonial) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  const result = await db.insert(testimonials).values({ ...testimonial, status: "pending" });
  return result[0].insertId;
}
async function getPublishedTestimonials() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(testimonials).where(eq(testimonials.status, "published")).orderBy(desc(testimonials.createdAt)).limit(6);
}
async function getAdminOverview() {
  const db = await getDb();
  const fallback = { userCount: 0, collectionCount: 0, activeCollectionCount: 0, contributionCount: 0, collectedVolume: 0, pendingTestimonialCount: 0 };
  if (!db) return fallback;
  const [userRows, collectionRows, contributionRows, pendingRows] = await Promise.all([
    db.select({ count: sql`COUNT(*)` }).from(users),
    db.select({ count: sql`COUNT(*)`, activeCount: sql`SUM(CASE WHEN ${collections.status} = 'active' THEN 1 ELSE 0 END)` }).from(collections),
    db.select({ count: sql`COUNT(*)`, volume: sql`COALESCE(SUM(${contributions.amount}), 0)` }).from(contributions),
    db.select({ count: sql`COUNT(*)` }).from(testimonials).where(eq(testimonials.status, "pending"))
  ]);
  return {
    userCount: Number(userRows[0]?.count ?? 0),
    collectionCount: Number(collectionRows[0]?.count ?? 0),
    activeCollectionCount: Number(collectionRows[0]?.activeCount ?? 0),
    contributionCount: Number(contributionRows[0]?.count ?? 0),
    collectedVolume: Number(contributionRows[0]?.volume ?? 0),
    pendingTestimonialCount: Number(pendingRows[0]?.count ?? 0)
  };
}
function percentageChange(current, previous) {
  if (previous === 0) return current === 0 ? 0 : null;
  return Math.round((current - previous) / previous * 100);
}
function calculateCommissionRevenue(rows) {
  return rows.reduce((total, row) => total + Math.round(Number(row.amount) * Number(row.commissionPercent) / 100), 0);
}
async function getAdminAnalytics(period) {
  const db = await getDb();
  const now = /* @__PURE__ */ new Date();
  const end = new Date(now);
  const isYear = period === "year";
  const dayCount = period === "7d" ? 7 : 30;
  const start = isYear ? new Date(now.getFullYear(), 0, 1) : new Date(now.getFullYear(), now.getMonth(), now.getDate() - (dayCount - 1));
  start.setHours(0, 0, 0, 0);
  const previousStart = isYear ? new Date(now.getFullYear() - 1, 0, 1) : new Date(start.getFullYear(), start.getMonth(), start.getDate() - dayCount);
  const bucketCount = isYear ? now.getMonth() + 1 : dayCount;
  const bucketKey = (date) => isYear ? `${date.getFullYear()}-${date.getMonth()}` : date.toISOString().slice(0, 10);
  const bucketLabel = (date) => new Intl.DateTimeFormat("fr-FR", isYear ? { month: "short" } : { day: "2-digit", month: "short" }).format(date);
  if (!db) return { period, revenueEstimate: 0, volume: 0, orders: 0, collectionsCreated: 0, averageOrder: 0, changes: { revenueEstimate: 0, volume: 0, orders: 0 }, series: Array.from({ length: bucketCount }, (_, index) => ({ label: String(index + 1), volume: 0, orders: 0 })), currentMonth: { volume: 0, orders: 0 }, yearToDate: { volume: 0, orders: 0 } };
  const [currentContributions, previousContributions, currentCollections, monthContributions, yearContributions] = await Promise.all([
    db.select({ amount: contributions.amount, createdAt: contributions.createdAt, commissionPercent: contributions.commissionPercent }).from(contributions).where(and(gte(contributions.createdAt, start), lt(contributions.createdAt, end))),
    db.select({ amount: contributions.amount, commissionPercent: contributions.commissionPercent }).from(contributions).where(and(gte(contributions.createdAt, previousStart), lt(contributions.createdAt, start))),
    db.select({ count: sql`COUNT(*)` }).from(collections).where(and(gte(collections.createdAt, start), lt(collections.createdAt, end))),
    db.select({ amount: contributions.amount }).from(contributions).where(and(gte(contributions.createdAt, new Date(now.getFullYear(), now.getMonth(), 1)), lt(contributions.createdAt, end))),
    db.select({ amount: contributions.amount }).from(contributions).where(and(gte(contributions.createdAt, new Date(now.getFullYear(), 0, 1)), lt(contributions.createdAt, end)))
  ]);
  const volume = currentContributions.reduce((total, row) => total + Number(row.amount), 0);
  const previousVolume = previousContributions.reduce((total, row) => total + Number(row.amount), 0);
  const orders = currentContributions.length;
  const previousOrders = previousContributions.length;
  const revenueEstimate = calculateCommissionRevenue(currentContributions);
  const previousRevenue = calculateCommissionRevenue(previousContributions);
  const buckets = /* @__PURE__ */ new Map();
  for (let index = 0; index < bucketCount; index++) {
    const bucketDate = isYear ? new Date(now.getFullYear(), index, 1) : new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
    buckets.set(bucketKey(bucketDate), { label: bucketLabel(bucketDate), volume: 0, orders: 0 });
  }
  currentContributions.forEach((row) => {
    const bucket = buckets.get(bucketKey(new Date(row.createdAt)));
    if (bucket) {
      bucket.volume += Number(row.amount);
      bucket.orders += 1;
    }
  });
  const monthlyVolume = monthContributions.reduce((total, row) => total + Number(row.amount), 0);
  const yearlyVolume = yearContributions.reduce((total, row) => total + Number(row.amount), 0);
  return { period, revenueEstimate, volume, orders, collectionsCreated: Number(currentCollections[0]?.count ?? 0), averageOrder: orders ? Math.round(volume / orders) : 0, changes: { revenueEstimate: percentageChange(revenueEstimate, previousRevenue), volume: percentageChange(volume, previousVolume), orders: percentageChange(orders, previousOrders) }, series: Array.from(buckets.values()), currentMonth: { volume: monthlyVolume, orders: monthContributions.length }, yearToDate: { volume: yearlyVolume, orders: yearContributions.length } };
}
async function getAdminCollections(limit = 12) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select({
    id: collections.id,
    slug: collections.slug,
    title: collections.title,
    eventType: collections.eventType,
    customEventType: collections.customEventType,
    goalAmount: collections.goalAmount,
    status: collections.status,
    createdAt: collections.createdAt,
    organizerName: users.name,
    organizerEmail: users.email
  }).from(collections).leftJoin(users, eq(collections.organizerId, users.id)).orderBy(desc(collections.createdAt)).limit(limit);
  return Promise.all(rows.map(async (row) => ({ ...row, ...await getCollectionSummary(row.id) })));
}
async function getAdminRecentContributions(limit = 12) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: contributions.id, amount: contributions.amount, contributorName: contributions.contributorName, createdAt: contributions.createdAt, collectionTitle: collections.title, collectionSlug: collections.slug }).from(contributions).innerJoin(collections, eq(contributions.collectionId, collections.id)).orderBy(desc(contributions.createdAt)).limit(limit);
}
async function getAdminPendingTestimonials(limit = 12) {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: testimonials.id, rating: testimonials.rating, message: testimonials.message, createdAt: testimonials.createdAt, userName: users.name, userEmail: users.email }).from(testimonials).leftJoin(users, eq(testimonials.userId, users.id)).where(eq(testimonials.status, "pending")).orderBy(desc(testimonials.createdAt)).limit(limit);
}
async function getCollectionBySlug(slug) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(collections).where(eq(collections.slug, slug)).limit(1);
  return rows[0];
}
async function createCollection(collection) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  const result = await db.insert(collections).values(collection);
  return result[0].insertId;
}
async function updateCollectionDetails(collectionId, input) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.update(collections).set(input).where(eq(collections.id, collectionId));
  const rows = await db.select().from(collections).where(eq(collections.id, collectionId)).limit(1);
  return rows[0];
}
async function setCollectionStatus(collectionId, status) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.update(collections).set({ status }).where(eq(collections.id, collectionId));
  const rows = await db.select().from(collections).where(eq(collections.id, collectionId)).limit(1);
  return rows[0];
}
async function deleteCollectionWithoutFinancialActivity(collectionId) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  return db.transaction(async (tx) => {
    const [paymentRows, contributionRows, withdrawalRows] = await Promise.all([
      tx.select({ count: sql`COUNT(*)` }).from(pawaPayments).where(eq(pawaPayments.collectionId, collectionId)),
      tx.select({ count: sql`COUNT(*)` }).from(contributions).where(eq(contributions.collectionId, collectionId)),
      tx.select({ count: sql`COUNT(*)` }).from(collectionWithdrawals).where(eq(collectionWithdrawals.collectionId, collectionId))
    ]);
    const paymentCount = Number(paymentRows[0]?.count ?? 0);
    const contributionCount = Number(contributionRows[0]?.count ?? 0);
    const withdrawalCount = Number(withdrawalRows[0]?.count ?? 0);
    if (paymentCount || contributionCount || withdrawalCount) return { deleted: false, paymentCount, contributionCount, withdrawalCount };
    await tx.delete(collections).where(eq(collections.id, collectionId));
    return { deleted: true, paymentCount: 0, contributionCount: 0, withdrawalCount: 0 };
  });
}
async function getMobileMoneyDestinationsForUser(userId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(mobileMoneyDestinations).where(eq(mobileMoneyDestinations.userId, userId)).orderBy(desc(mobileMoneyDestinations.createdAt));
}
async function createMobileMoneyDestination(destination) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  const result = await db.insert(mobileMoneyDestinations).values({ ...destination, status: "verified", verifiedAt: /* @__PURE__ */ new Date() });
  const rows = await db.select().from(mobileMoneyDestinations).where(eq(mobileMoneyDestinations.id, Number(result[0].insertId))).limit(1);
  return rows[0];
}
async function getMobileMoneyDestinationForUser(destinationId, userId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(mobileMoneyDestinations).where(and(eq(mobileMoneyDestinations.id, destinationId), eq(mobileMoneyDestinations.userId, userId))).limit(1);
  return rows[0];
}
async function verifyMobileMoneyDestination(destinationId) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.update(mobileMoneyDestinations).set({ status: "verified", verifiedAt: /* @__PURE__ */ new Date() }).where(eq(mobileMoneyDestinations.id, destinationId));
  const rows = await db.select().from(mobileMoneyDestinations).where(eq(mobileMoneyDestinations.id, destinationId)).limit(1);
  return rows[0];
}
async function getAdminMobileMoneyDestinations() {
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
    organizerEmail: users.email
  }).from(mobileMoneyDestinations).innerJoin(users, eq(mobileMoneyDestinations.userId, users.id)).orderBy(desc(mobileMoneyDestinations.createdAt)).limit(100);
}
async function getCollectionWithdrawals(collectionId) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.collectionId, collectionId)).orderBy(desc(collectionWithdrawals.requestedAt));
}
async function getAdminCollectionWithdrawals() {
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
    destinationPhoneNumber: mobileMoneyDestinations.phoneNumber
  }).from(collectionWithdrawals).innerJoin(collections, eq(collectionWithdrawals.collectionId, collections.id)).innerJoin(users, eq(collectionWithdrawals.organizerId, users.id)).innerJoin(mobileMoneyDestinations, eq(collectionWithdrawals.destinationId, mobileMoneyDestinations.id)).orderBy(desc(collectionWithdrawals.createdAt)).limit(100);
}
async function getCollectionWithdrawableBalance(collectionId, now = /* @__PURE__ */ new Date()) {
  const availability = await getCollectionWithdrawalAvailability(collectionId, now);
  return availability.availableBalance;
}
async function getCollectionWithdrawalAvailability(collectionId, now = /* @__PURE__ */ new Date()) {
  const db = await getDb();
  if (!db) return { availableBalance: 0, grossConfirmedAmount: 0, platformCommissionAmount: 0, reservedWithdrawalAmount: 0, safetyHoldAmount: 0, safetyHoldCount: 0, nextAvailableAt: null };
  const [paymentRows, withdrawalRows] = await Promise.all([
    db.select({ amount: contributions.amount, commissionPercent: contributions.commissionPercent, completedAt: pawaPayments.completedAt }).from(contributions).innerJoin(pawaPayments, eq(contributions.paymentId, pawaPayments.depositId)).where(eq(contributions.collectionId, collectionId)),
    getCollectionWithdrawals(collectionId)
  ]);
  const grossConfirmedAmount = paymentRows.reduce((total, payment) => payment.completedAt ? total + payment.amount : total, 0);
  const platformCommissionAmount = paymentRows.reduce((total, payment) => payment.completedAt ? total + Math.round(payment.amount * payment.commissionPercent / 100) : total, 0);
  const reservedWithdrawalAmount = withdrawalRows.filter((withdrawal) => ["pending_review", "accepted", "processing", "completed"].includes(withdrawal.status)).reduce((total, withdrawal) => total + withdrawal.amount + withdrawal.payoutFeeAmount, 0);
  return {
    availableBalance: calculateWithdrawableBalance({ contributions: paymentRows, withdrawals: withdrawalRows, now }),
    grossConfirmedAmount,
    platformCommissionAmount,
    reservedWithdrawalAmount,
    safetyHoldAmount: 0,
    safetyHoldCount: 0,
    nextAvailableAt: null
  };
}
async function createCollectionWithdrawal(input) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.insert(collectionWithdrawals).values({ ...input, status: "pending_review", providerStatus: "NOT_INITIATED" });
  const rows = await db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.payoutId, input.payoutId)).limit(1);
  return rows[0];
}
async function getCollectionWithdrawalByPayoutId(payoutId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.payoutId, payoutId)).limit(1);
  return rows[0];
}
async function getCollectionWithdrawalById(withdrawalId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(collectionWithdrawals).where(eq(collectionWithdrawals.id, withdrawalId)).limit(1);
  return rows[0];
}
async function applyCollectionWithdrawalStatus(input) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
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
    acceptedAt: withdrawal.acceptedAt ?? /* @__PURE__ */ new Date(),
    completedAt: isCompleted ? /* @__PURE__ */ new Date() : null
  }).where(eq(collectionWithdrawals.payoutId, input.payoutId));
  return getCollectionWithdrawalByPayoutId(input.payoutId);
}
async function createPawaPayment(payment) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.insert(pawaPayments).values({ ...payment, status: "pending", providerStatus: "CREATED" });
  return getPawaPaymentByDepositId(payment.depositId);
}
async function getPawaPaymentByDepositId(depositId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(pawaPayments).where(eq(pawaPayments.depositId, depositId)).limit(1);
  return rows[0];
}
async function applyPawaPaymentStatus(input) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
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
      completedAt: isCompleted ? /* @__PURE__ */ new Date() : null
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
        paymentId: payment.depositId
      }).onDuplicateKeyUpdate({ set: { paymentId: payment.depositId } });
    }
  });
  return getPawaPaymentByDepositId(input.depositId);
}
async function createAssociationSubscription(subscription) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  await db.insert(associationSubscriptions).values({ ...subscription, status: "pending", providerStatus: "CREATED" });
  return getAssociationSubscriptionByDepositId(subscription.depositId);
}
async function getAssociationSubscriptionByDepositId(depositId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.depositId, depositId)).limit(1);
  return rows[0];
}
async function getLatestAssociationSubscriptionForUser(userId) {
  const db = await getDb();
  if (!db) return void 0;
  const rows = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.userId, userId)).orderBy(desc(associationSubscriptions.createdAt)).limit(1);
  return rows[0];
}
async function getActiveAssociationSubscriptionForUser(userId) {
  const db = await getDb();
  if (!db) return void 0;
  const now = Date.now();
  const rows = await db.select().from(associationSubscriptions).where(eq(associationSubscriptions.userId, userId)).orderBy(desc(associationSubscriptions.endsAt));
  return rows.find((subscription) => subscription.status === "active" && subscription.endsAt && subscription.endsAt.getTime() > now);
}
function calculateAssociationSubscriptionWindow(now, subscriptions) {
  const activeEnd = subscriptions.filter((item) => item.status === "active" && item.endsAt && item.endsAt.getTime() > now.getTime()).map((item) => item.endsAt).sort((left, right) => right.getTime() - left.getTime())[0];
  const startsAt = activeEnd ?? now;
  const endsAt = new Date(startsAt);
  endsAt.setMonth(endsAt.getMonth() + 1);
  return { startsAt, endsAt };
}
async function applyAssociationSubscriptionStatus(input) {
  const db = await getDb();
  if (!db) throw new Error("La base de donn\xE9es est indisponible.");
  const subscription = await getAssociationSubscriptionByDepositId(input.depositId);
  if (!subscription || subscription.status === "active") return subscription;
  const isCompleted = input.providerStatus === "COMPLETED";
  const isFailed = input.providerStatus === "FAILED" || input.providerStatus === "REJECTED";
  const status = isCompleted ? "active" : isFailed ? "failed" : "pending";
  const now = /* @__PURE__ */ new Date();
  let startsAt = null;
  let endsAt = null;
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
      activatedAt: isCompleted ? now : null
    }).where(eq(associationSubscriptions.depositId, input.depositId));
  });
  return getAssociationSubscriptionByDepositId(input.depositId);
}
async function getCollectionSummary(collectionId) {
  const db = await getDb();
  if (!db) return { totalCollected: 0, contributorCount: 0 };
  const rows = await db.select({
    totalCollected: sql`COALESCE(SUM(${contributions.amount}), 0)`,
    contributorCount: sql`COUNT(${contributions.id})`
  }).from(contributions).where(eq(contributions.collectionId, collectionId));
  return {
    totalCollected: Number(rows[0]?.totalCollected ?? 0),
    contributorCount: Number(rows[0]?.contributorCount ?? 0)
  };
}
async function getOrganizerCollections(organizerId) {
  const db = await getDb();
  if (!db) return [];
  const rows = await db.select().from(collections).where(eq(collections.organizerId, organizerId)).orderBy(desc(collections.createdAt));
  return Promise.all(
    rows.map(async (collection) => ({
      ...collection,
      ...await getCollectionSummary(collection.id)
    }))
  );
}
async function getContributionsForCollection(collectionId, limit) {
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(contributions).where(eq(contributions.collectionId, collectionId)).orderBy(desc(contributions.createdAt));
  return limit ? query.limit(limit) : query;
}

// server/_core/cookies.ts
function isSecureRequest(req) {
  if (req.protocol === "https") return true;
  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;
  const protoList = Array.isArray(forwardedProto) ? forwardedProto : forwardedProto.split(",");
  return protoList.some((proto) => proto.trim().toLowerCase() === "https");
}
function getSessionCookieOptions(req) {
  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req)
  };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client) {
    this.client = client;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: OAUTH_SERVER_URL is not configured! Set OAUTH_SERVER_URL environment variable."
      );
    }
  }
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name } = payload;
      if (!isNonEmptyString(openId) || !isNonEmptyString(appId) || !isNonEmptyString(name)) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return user;
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
function registerOAuthRoutes(app) {
  app.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader2(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: /* @__PURE__ */ new Date()
      });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error);
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}

// server/_core/storageProxy.ts
function registerStorageProxy(app) {
  app.get("/manus-storage/*", async (req, res) => {
    const key = req.params[0];
    if (!key) {
      res.status(400).send("Missing storage key");
      return;
    }
    if (!ENV.forgeApiUrl || !ENV.forgeApiKey) {
      res.status(500).send("Storage proxy not configured");
      return;
    }
    try {
      const forgeUrl = new URL(
        "v1/storage/presign/get",
        ENV.forgeApiUrl.replace(/\/+$/, "") + "/"
      );
      forgeUrl.searchParams.set("path", key);
      const forgeResp = await fetch(forgeUrl, {
        headers: { Authorization: `Bearer ${ENV.forgeApiKey}` }
      });
      if (!forgeResp.ok) {
        const body = await forgeResp.text().catch(() => "");
        console.error(`[StorageProxy] forge error: ${forgeResp.status} ${body}`);
        res.status(502).send("Storage backend error");
        return;
      }
      const { url } = await forgeResp.json();
      if (!url) {
        res.status(502).send("Empty signed URL from backend");
        return;
      }
      res.set("Cache-Control", "no-store");
      res.redirect(307, url);
    } catch (err) {
      console.error("[StorageProxy] failed:", err);
      res.status(502).send("Storage proxy error");
    }
  });
}

// server/routers.ts
import { TRPCError as TRPCError3 } from "@trpc/server";
import { nanoid } from "nanoid";
import { z as z2 } from "zod";

// shared/collection.ts
var EVENT_TYPES = ["obseques", "mariage", "bapteme", "dot", "tontine", "autre"];
function slugifyCollectionTitle(title) {
  const normalized = title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 54);
  return normalized || "cotisation";
}
function collectionIsOpen(deadline, status) {
  if (status !== "active") return false;
  if (!deadline) return true;
  const now = /* @__PURE__ */ new Date();
  const deadlineDate = new Date(deadline);
  deadlineDate.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return deadlineDate.getTime() >= now.getTime();
}

// shared/pricing.ts
var PRICING_PLANS = {
  free: {
    id: "free",
    name: "Gratuit",
    monthlyPrice: 0,
    collectionCommissionPercent: 3,
    multiCollectionHistory: false
  },
  association: {
    id: "association",
    name: "Association",
    monthlyPrice: 5e3,
    collectionCommissionPercent: 0,
    multiCollectionHistory: true
  }
};

// server/pawapay.ts
function tokenHeaders() {
  if (!ENV.pawaPayApiToken) {
    throw new Error("PawaPay API token is not configured. Please set PAWAPAY_API_TOKEN environment variable.");
  }
  return { Authorization: `Bearer ${ENV.pawaPayApiToken}`, "Content-Type": "application/json" };
}
async function readJson(response) {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = body?.failureReason?.failureMessage || body?.message || `Erreur pawaPay (${response.status})`;
    throw new Error(detail);
  }
  return body;
}
async function initiatePawaPayDeposit(input) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/deposits`, {
    method: "POST",
    headers: tokenHeaders(),
    body: JSON.stringify({
      depositId: input.depositId,
      amount: String(input.amount),
      currency: input.currency,
      payer: { type: "MMO", accountDetails: { phoneNumber: input.phoneNumber, provider: input.provider } },
      clientReferenceId: input.clientReferenceId,
      customerMessage: "Cotisation Plus"
    })
  });
  return readJson(response);
}
async function getPawaPayDeposit(depositId) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/deposits/${depositId}`, { headers: tokenHeaders() });
  return readJson(response);
}
async function getPawaPayActiveConfiguration(operationType) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/active-conf?operationType=${operationType}`, { headers: tokenHeaders() });
  return readJson(response);
}
function flattenPawaPayPaymentOptions(configuration, operationType) {
  return (configuration.countries ?? []).flatMap((country) => (country.providers ?? []).flatMap((provider) => (provider.currencies ?? []).flatMap((currency) => {
    const operation = currency.operationTypes?.[operationType];
    if (!operation) return [];
    return [{
      country: country.country,
      countryName: country.displayName?.fr || country.displayName?.en || country.country,
      dialCode: country.prefix ?? "",
      provider: provider.provider,
      providerName: provider.displayName ?? provider.provider,
      currency: currency.currency,
      minAmount: Number(operation.minAmount ?? 0),
      maxAmount: Number(operation.maxAmount ?? Number.MAX_SAFE_INTEGER),
      decimalsInAmount: operation.decimalsInAmount ?? "NONE",
      status: operation.status ?? "CLOSED",
      authType: operation.authType
    }];
  })));
}
async function predictPawaPayProvider(phoneNumber) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/predict-provider`, {
    method: "POST",
    headers: tokenHeaders(),
    body: JSON.stringify({ phoneNumber })
  });
  return readJson(response);
}
async function initiatePawaPayPayout(input) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/payouts`, {
    method: "POST",
    headers: tokenHeaders(),
    body: JSON.stringify({
      payoutId: input.payoutId,
      amount: String(input.amount),
      currency: input.currency,
      recipient: { type: "MMO", accountDetails: { phoneNumber: input.phoneNumber, provider: input.provider } },
      clientReferenceId: input.clientReferenceId,
      customerMessage: "Cotisation Plus"
    })
  });
  return readJson(response);
}
async function getPawaPayPayout(payoutId) {
  const response = await fetch(`${ENV.pawaPayBaseUrl}/v2/payouts/${payoutId}`, { headers: tokenHeaders() });
  return readJson(response);
}

// server/exchangeRates.ts
async function quoteToXof(sourceAmount, sourceCurrency) {
  if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) throw new Error("Le montant de paiement est invalide.");
  if (sourceCurrency === "XOF") return { sourceCurrency, targetCurrency: "XOF", sourceAmount, targetAmount: Math.round(sourceAmount), rate: 1, quotedAt: /* @__PURE__ */ new Date() };
  if (!ENV.exchangeRateApiKey) throw new Error("La source de change n\u2019est pas configur\xE9e.");
  const response = await fetch(`https://v6.exchangerate-api.com/v6/${ENV.exchangeRateApiKey}/latest/XOF`);
  const payload = await response.json().catch(() => ({}));
  const currencyPerXof = payload.conversion_rates?.[sourceCurrency];
  if (!response.ok || payload.result !== "success" || !currencyPerXof || currencyPerXof <= 0) {
    throw new Error("Le taux de change de cette devise est indisponible. R\xE9essayez dans quelques instants.");
  }
  const rate = 1 / currencyPerXof;
  return { sourceCurrency, targetCurrency: "XOF", sourceAmount, targetAmount: Math.round(sourceAmount * rate), rate, quotedAt: /* @__PURE__ */ new Date() };
}
async function quoteFromXof(sourceAmount, targetCurrency) {
  if (!Number.isFinite(sourceAmount) || sourceAmount <= 0) throw new Error("Le montant de r\xE9f\xE9rence est invalide.");
  if (targetCurrency === "XOF") return { sourceCurrency: "XOF", targetCurrency, sourceAmount, targetAmount: Math.round(sourceAmount), rate: 1, quotedAt: /* @__PURE__ */ new Date() };
  if (!ENV.exchangeRateApiKey) throw new Error("La source de change n\u2019est pas configur\xE9e.");
  const response = await fetch(`https://v6.exchangerate-api.com/v6/${ENV.exchangeRateApiKey}/latest/XOF`);
  const payload = await response.json().catch(() => ({}));
  const rate = payload.conversion_rates?.[targetCurrency];
  if (!response.ok || payload.result !== "success" || !rate || rate <= 0) {
    throw new Error("Le taux de change de cette devise est indisponible. R\xE9essayez dans quelques instants.");
  }
  return { sourceCurrency: "XOF", targetCurrency, sourceAmount, targetAmount: Math.round(sourceAmount * rate), rate, quotedAt: /* @__PURE__ */ new Date() };
}

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({
  transformer: superjson
});
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async (opts) => {
  const { ctx, next } = opts;
  if (!ctx.user) {
    throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }
  return next({
    ctx: {
      ...ctx,
      user: ctx.user
    }
  });
});
var protectedProcedure = t.procedure.use(requireUser);
var adminProcedure = t.procedure.use(
  t.middleware(async (opts) => {
    const { ctx, next } = opts;
    if (!ctx.user || ctx.user.role !== "admin") {
      throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }
    return next({
      ctx: {
        ...ctx,
        user: ctx.user
      }
    });
  })
);

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/storage.ts
function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;
  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set BUILT_IN_FORGE_API_URL and BUILT_IN_FORGE_API_KEY"
    );
  }
  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}
function normalizeKey(relKey) {
  return relKey.replace(/^\/+/, "");
}
function appendHashSuffix(relKey) {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}
async function storagePut(relKey, data, contentType = "application/octet-stream") {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }
  const { url: s3Url } = await presignResp.json();
  if (!s3Url) throw new Error("Forge returned empty presign URL");
  const blob = typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data], { type: contentType });
  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob
  });
  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }
  return { key, url: `/manus-storage/${key}` };
}

// server/routers.ts
var collectionInput = z2.object({
  title: z2.string().trim().min(4, "Le titre doit contenir au moins 4 caract\xE8res.").max(160),
  description: z2.string().trim().min(10, "Ajoutez quelques mots pour expliquer la collecte.").max(2e3),
  eventType: z2.enum(EVENT_TYPES),
  customEventType: z2.string().trim().min(2).max(100).optional(),
  goalAmount: z2.number().int().min(5e3, "L\u2019objectif minimum est de 5 000 FCFA.").max(2e9),
  deadline: z2.string().datetime().optional(),
  photoDataUrl: z2.string().max(3e6).optional()
}).superRefine((input, context) => {
  if (input.eventType === "autre" && !input.customEventType?.trim()) {
    context.addIssue({ code: "custom", path: ["customEventType"], message: "Pr\xE9cisez le type de collecte." });
  }
});
async function storeCollectionPhoto(photoDataUrl, organizerId) {
  const matched = photoDataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!matched) {
    throw new TRPCError3({ code: "BAD_REQUEST", message: "La photo doit \xEAtre au format PNG, JPEG ou WebP." });
  }
  const [, mimeType, encoded] = matched;
  const file = Buffer.from(encoded, "base64");
  if (file.length > 2e6) {
    throw new TRPCError3({ code: "PAYLOAD_TOO_LARGE", message: "La photo ne doit pas d\xE9passer 2 Mo." });
  }
  const extension = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
  const uploaded = await storagePut(`collections/${organizerId}/cover.${extension}`, file, mimeType);
  return uploaded.url;
}
async function getOperationalPawaPayOption(input, operationType) {
  const configuration = await getPawaPayActiveConfiguration(operationType);
  return flattenPawaPayPaymentOptions(configuration, operationType).find((option) => option.status === "OPERATIONAL" && option.country === input.country && option.currency === input.currency && option.provider === input.provider);
}
var appRouter = router({
  // if you need to use socket.io, read and register route in server/_core/index.ts, all api should start with '/api/' so that the gateway can route correctly
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true
      };
    })
  }),
  settings: router({
    mine: protectedProcedure.query(({ ctx }) => getOrganizerSettings(ctx.user.id)),
    update: protectedProcedure.input(z2.object({ showContributorList: z2.boolean(), showContributionMessages: z2.boolean() })).mutation(({ ctx, input }) => saveOrganizerSettings({ userId: ctx.user.id, ...input }))
  }),
  testimonials: router({
    published: publicProcedure.query(() => getPublishedTestimonials()),
    create: protectedProcedure.input(z2.object({ rating: z2.number().int().min(1).max(5), message: z2.string().trim().min(20, "Partagez au moins une phrase sur votre exp\xE9rience.").max(800) })).mutation(async ({ ctx, input }) => {
      const id = await createTestimonial({ userId: ctx.user.id, rating: input.rating, message: input.message });
      return { id, status: "pending" };
    })
  }),
  admin: router({
    overview: adminProcedure.query(() => getAdminOverview()),
    analytics: adminProcedure.input(z2.object({ period: z2.enum(["7d", "30d", "year"]) })).query(({ input }) => getAdminAnalytics(input.period)),
    collections: adminProcedure.query(() => getAdminCollections()),
    recentContributions: adminProcedure.query(() => getAdminRecentContributions()),
    pendingTestimonials: adminProcedure.query(() => getAdminPendingTestimonials()),
    withdrawals: adminProcedure.query(() => getAdminCollectionWithdrawals()),
    mobileMoneyDestinations: adminProcedure.query(() => getAdminMobileMoneyDestinations()),
    verifyMobileMoneyDestination: adminProcedure.input(z2.object({ destinationId: z2.number().int().positive() })).mutation(({ input }) => verifyMobileMoneyDestination(input.destinationId)),
    initiateMobileMoneyWithdrawal: adminProcedure.input(z2.object({ withdrawalId: z2.number().int().positive() })).mutation(async ({ input }) => {
      const withdrawal = await getCollectionWithdrawalById(input.withdrawalId);
      if (!withdrawal) throw new TRPCError3({ code: "NOT_FOUND", message: "Demande de retrait introuvable." });
      if (withdrawal.status !== "pending_review") throw new TRPCError3({ code: "CONFLICT", message: "Ce retrait a d\xE9j\xE0 \xE9t\xE9 trait\xE9 ou annul\xE9." });
      const option = await getOperationalPawaPayOption(withdrawal, "PAYOUT");
      if (!option || withdrawal.amount < option.minAmount || withdrawal.amount > option.maxAmount) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Le payout n\u2019est pas disponible pour cette destination ou ce montant." });
      }
      const response = await initiatePawaPayPayout({
        payoutId: withdrawal.payoutId,
        amount: withdrawal.amount,
        currency: withdrawal.currency,
        phoneNumber: withdrawal.phoneNumber,
        provider: withdrawal.provider,
        clientReferenceId: `W-${withdrawal.id}`
      });
      return applyCollectionWithdrawalStatus({
        payoutId: withdrawal.payoutId,
        providerStatus: response.status ?? "UNKNOWN",
        failureCode: response.failureReason?.failureCode,
        failureMessage: response.failureReason?.failureMessage
      });
    })
  }),
  collections: router({
    create: protectedProcedure.input(collectionInput).mutation(async ({ ctx, input }) => {
      const suffix = nanoid(7).toLowerCase();
      const slug = `${slugifyCollectionTitle(input.title)}-${suffix}`;
      const photoUrl = input.photoDataUrl ? await storeCollectionPhoto(input.photoDataUrl, ctx.user.id) : void 0;
      const activeAssociation = await getActiveAssociationSubscriptionForUser(ctx.user.id);
      const id = await createCollection({
        organizerId: ctx.user.id,
        slug,
        title: input.title,
        description: input.description,
        eventType: input.eventType,
        customEventType: input.eventType === "autre" ? input.customEventType?.trim() : null,
        goalAmount: input.goalAmount,
        commissionPercent: activeAssociation ? PRICING_PLANS.association.collectionCommissionPercent : PRICING_PLANS.free.collectionCommissionPercent,
        deadline: input.deadline ? new Date(input.deadline) : null,
        photoUrl: photoUrl ?? null
      });
      return { id, slug };
    }),
    mine: protectedProcedure.query(async ({ ctx }) => getOrganizerCollections(ctx.user.id)),
    update: protectedProcedure.input(z2.object({
      slug: z2.string().min(3).max(96),
      title: z2.string().trim().min(5).max(120),
      description: z2.string().trim().min(10).max(1500),
      goalAmount: z2.number().int().min(1e3).max(1e9),
      deadline: z2.string().datetime().nullable()
    })).mutation(async ({ ctx, input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const summary = await getCollectionSummary(collection.id);
      if (input.goalAmount < summary.totalCollected) throw new TRPCError3({ code: "BAD_REQUEST", message: "L\u2019objectif ne peut pas \xEAtre inf\xE9rieur au montant d\xE9j\xE0 collect\xE9." });
      const deadline = input.deadline ? new Date(input.deadline) : null;
      if (deadline && deadline.getTime() <= Date.now()) throw new TRPCError3({ code: "BAD_REQUEST", message: "La date limite doit \xEAtre dans le futur." });
      return updateCollectionDetails(collection.id, { title: input.title, description: input.description, goalAmount: input.goalAmount, deadline });
    }),
    setStatus: protectedProcedure.input(z2.object({ slug: z2.string().min(3).max(96), status: z2.enum(["active", "closed"]) })).mutation(async ({ ctx, input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      if (input.status === "active" && collection.deadline && collection.deadline.getTime() <= Date.now()) throw new TRPCError3({ code: "BAD_REQUEST", message: "Prolongez d\u2019abord la date limite avant de rouvrir cette collecte." });
      return setCollectionStatus(collection.id, input.status);
    }),
    delete: protectedProcedure.input(z2.object({ slug: z2.string().min(3).max(96) })).mutation(async ({ ctx, input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const result = await deleteCollectionWithoutFinancialActivity(collection.id);
      if (!result.deleted) throw new TRPCError3({ code: "BAD_REQUEST", message: "Cette collecte contient des paiements, contributions ou retraits. Pour pr\xE9server la tra\xE7abilit\xE9, cl\xF4turez-la plut\xF4t que de la supprimer." });
      return result;
    }),
    detail: protectedProcedure.input(z2.object({ slug: z2.string().min(3).max(96) })).query(async ({ ctx, input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) {
        throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      }
      const [summary, contributionList] = await Promise.all([
        getCollectionSummary(collection.id),
        getContributionsForCollection(collection.id)
      ]);
      return { ...collection, ...summary, contributions: contributionList };
    }),
    publicBySlug: publicProcedure.input(z2.object({ slug: z2.string().min(3).max(96) })).query(async ({ input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection) return null;
      const [summary, latestContributions, settings] = await Promise.all([
        getCollectionSummary(collection.id),
        getContributionsForCollection(collection.id, 7),
        getOrganizerSettings(collection.organizerId)
      ]);
      const publicContributions = settings.showContributorList ? latestContributions.map((contribution) => ({
        ...contribution,
        message: settings.showContributionMessages ? contribution.message : null
      })) : [];
      return {
        ...collection,
        ...summary,
        isOpen: collectionIsOpen(collection.deadline, collection.status),
        showContributorList: settings.showContributorList,
        showContributionMessages: settings.showContributionMessages,
        latestContributions: publicContributions
      };
    })
  }),
  payments: router({
    options: publicProcedure.input(z2.object({ operationType: z2.enum(["DEPOSIT", "PAYOUT"]) })).query(async ({ input }) => {
      const configuration = await getPawaPayActiveConfiguration(input.operationType);
      return flattenPawaPayPaymentOptions(configuration, input.operationType).filter((option) => option.status === "OPERATIONAL");
    })
  }),
  withdrawals: router({
    destinations: protectedProcedure.query(async ({ ctx }) => getMobileMoneyDestinationsForUser(ctx.user.id)),
    registerDestination: protectedProcedure.input(z2.object({
      country: z2.string().length(3),
      currency: z2.string().length(3),
      provider: z2.string().min(3).max(64),
      phoneNumber: z2.string().trim().regex(/^\d{8,18}$/, "Utilisez le format international sans le signe + ni espace.")
    })).mutation(async ({ ctx, input }) => {
      const option = await getOperationalPawaPayOption(input, "PAYOUT");
      if (!option) throw new TRPCError3({ code: "BAD_REQUEST", message: "Cette destination Mobile Money n\u2019est pas disponible pour les retraits." });
      const predicted = await predictPawaPayProvider(input.phoneNumber);
      if (predicted.country !== input.country || predicted.provider !== input.provider || !predicted.phoneNumber) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Le num\xE9ro ne correspond pas au pays et \xE0 l\u2019op\xE9rateur s\xE9lectionn\xE9s." });
      }
      return createMobileMoneyDestination({ ...input, phoneNumber: predicted.phoneNumber, userId: ctx.user.id });
    }),
    overview: protectedProcedure.input(z2.object({ slug: z2.string().min(3).max(96) })).query(async ({ ctx, input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const [availability, destinations, withdrawals] = await Promise.all([
        getCollectionWithdrawalAvailability(collection.id),
        getMobileMoneyDestinationsForUser(ctx.user.id),
        getCollectionWithdrawals(collection.id)
      ]);
      return { collectionId: collection.id, currency: "XOF", ...availability, payoutFeeAmount: getOrganizerPayoutFeeAmount({ amount: 1, currency: "XOF" }), destinations, withdrawals };
    }),
    request: protectedProcedure.input(z2.object({
      slug: z2.string().min(3).max(96),
      destinationId: z2.number().int().positive(),
      amount: z2.number().int().positive()
    })).mutation(async ({ ctx, input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection || collection.organizerId !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      const destination = await getMobileMoneyDestinationForUser(input.destinationId, ctx.user.id);
      if (!destination) throw new TRPCError3({ code: "NOT_FOUND", message: "Destination Mobile Money introuvable." });
      if (destination.currency !== "XOF") {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Cette collecte est tenue en FCFA. Les retraits dans une autre devise exigent d\u2019abord la configuration du r\xE8glement de change pawaPay." });
      }
      const option = await getOperationalPawaPayOption(destination, "PAYOUT");
      if (!option || input.amount < option.minAmount || input.amount > option.maxAmount) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Le montant n\u2019est pas accept\xE9 par cet op\xE9rateur Mobile Money." });
      }
      const availableBalance = await getCollectionWithdrawableBalance(collection.id);
      const payoutFeeAmount = getOrganizerPayoutFeeAmount({ amount: input.amount, currency: destination.currency });
      const eligibility = canRequestWithdrawal({ amount: input.amount, payoutFeeAmount, availableBalance, destinationVerified: destination.status === "verified" });
      if (!eligibility.ok) throw new TRPCError3({ code: "BAD_REQUEST", message: eligibility.reason });
      return createCollectionWithdrawal({
        collectionId: collection.id,
        organizerId: ctx.user.id,
        destinationId: destination.id,
        payoutId: crypto.randomUUID(),
        amount: input.amount,
        payoutFeeAmount,
        currency: destination.currency,
        country: destination.country,
        provider: destination.provider,
        phoneNumber: destination.phoneNumber
      });
    })
  }),
  contributions: router({
    quote: publicProcedure.input(z2.object({ amount: z2.number().int().positive(), currency: z2.string().length(3) })).query(async ({ input }) => quoteToXof(input.amount, input.currency)),
    initiatePawaPay: publicProcedure.input(
      z2.object({
        slug: z2.string().min(3).max(96),
        amount: z2.number().int().min(1, "Indiquez un montant valide.").max(2e9),
        contributorName: z2.string().trim().min(2, "Indiquez votre nom.").max(120),
        message: z2.string().trim().max(500).optional(),
        phoneNumber: z2.string().trim().regex(/^\d{8,18}$/, "Utilisez le format international sans le signe + ni espace."),
        country: z2.string().length(3),
        currency: z2.string().length(3),
        provider: z2.string().min(3).max(64)
      })
    ).mutation(async ({ input }) => {
      const collection = await getCollectionBySlug(input.slug);
      if (!collection) throw new TRPCError3({ code: "NOT_FOUND", message: "Collecte introuvable." });
      if (!collectionIsOpen(collection.deadline, collection.status)) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Cette collecte est cl\xF4tur\xE9e." });
      }
      const activeAssociation = await getActiveAssociationSubscriptionForUser(collection.organizerId);
      const commissionPercent = activeAssociation ? PRICING_PLANS.association.collectionCommissionPercent : PRICING_PLANS.free.collectionCommissionPercent;
      const option = await getOperationalPawaPayOption(input, "DEPOSIT");
      if (!option || input.amount < option.minAmount || input.amount > option.maxAmount) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Le montant, le pays ou l\u2019op\xE9rateur s\xE9lectionn\xE9 n\u2019est pas disponible pour ce paiement." });
      }
      const quote = await quoteToXof(input.amount, input.currency);
      const depositId = crypto.randomUUID();
      await createPawaPayment({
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
        currency: input.currency
      });
      try {
        const response = await initiatePawaPayDeposit({ depositId, amount: input.amount, currency: input.currency, phoneNumber: input.phoneNumber, provider: input.provider, clientReferenceId: `COL-${collection.id}` });
        const payment = await applyPawaPaymentStatus({
          depositId,
          providerStatus: response.status ?? "ACCEPTED",
          failureCode: response.failureReason?.failureCode,
          failureMessage: response.failureReason?.failureMessage
        });
        return { depositId, status: payment?.status ?? "pending", providerStatus: response.status ?? "ACCEPTED", failureMessage: payment?.failureMessage ?? null, sourceAmount: quote.sourceAmount, sourceCurrency: quote.sourceCurrency, amountXof: quote.targetAmount, exchangeRateToXof: quote.rate };
      } catch (error) {
        return { depositId, status: "pending", providerStatus: "UNKNOWN", failureMessage: error instanceof Error ? error.message : "La demande est en cours de v\xE9rification.", sourceAmount: quote.sourceAmount, sourceCurrency: quote.sourceCurrency, amountXof: quote.targetAmount, exchangeRateToXof: quote.rate };
      }
    }),
    paymentStatus: publicProcedure.input(z2.object({ depositId: z2.string().uuid() })).query(async ({ input }) => {
      let payment = await getPawaPaymentByDepositId(input.depositId);
      if (!payment) throw new TRPCError3({ code: "NOT_FOUND", message: "Paiement introuvable." });
      if (payment.status === "pending") {
        try {
          const lookup = await getPawaPayDeposit(input.depositId);
          if (lookup.status === "FOUND" && lookup.data) {
            payment = await applyPawaPaymentStatus({
              depositId: input.depositId,
              providerStatus: lookup.data.status,
              providerTransactionId: lookup.data.providerTransactionId,
              failureCode: lookup.data.failureReason?.failureCode,
              failureMessage: lookup.data.failureReason?.failureMessage
            }) ?? payment;
          }
        } catch {
        }
      }
      return { depositId: payment.depositId, status: payment.status, providerStatus: payment.providerStatus, failureMessage: payment.failureMessage };
    })
  }),
  subscriptions: router({
    mine: protectedProcedure.query(async ({ ctx }) => {
      const [subscription, activeSubscription] = await Promise.all([
        getLatestAssociationSubscriptionForUser(ctx.user.id),
        getActiveAssociationSubscriptionForUser(ctx.user.id)
      ]);
      return subscription ? { ...subscription, isActive: Boolean(activeSubscription), activeEndsAt: activeSubscription?.endsAt ?? null } : null;
    }),
    initiateAssociationPawaPay: protectedProcedure.input(z2.object({
      phoneNumber: z2.string().trim().regex(/^\d{8,18}$/, "Utilisez le format international sans le signe + ni espace."),
      country: z2.string().length(3),
      currency: z2.string().length(3),
      provider: z2.string().min(3).max(64)
    })).mutation(async ({ ctx, input }) => {
      const option = await getOperationalPawaPayOption(input, "DEPOSIT");
      if (!option) throw new TRPCError3({ code: "BAD_REQUEST", message: "Cette option Mobile Money n\u2019est pas disponible pour l\u2019abonnement." });
      const quote = await quoteFromXof(PRICING_PLANS.association.monthlyPrice, input.currency);
      if (quote.targetAmount < option.minAmount || quote.targetAmount > option.maxAmount) {
        throw new TRPCError3({ code: "BAD_REQUEST", message: "Le montant converti de l\u2019abonnement n\u2019est pas accept\xE9 par cet op\xE9rateur." });
      }
      const depositId = crypto.randomUUID();
      await createAssociationSubscription({
        userId: ctx.user.id,
        depositId,
        amount: quote.targetAmount,
        phoneNumber: input.phoneNumber,
        provider: input.provider,
        country: input.country,
        currency: input.currency
      });
      try {
        const response = await initiatePawaPayDeposit({
          depositId,
          amount: quote.targetAmount,
          currency: input.currency,
          phoneNumber: input.phoneNumber,
          provider: input.provider,
          clientReferenceId: `ASSOC-${ctx.user.id}`
        });
        const subscription = await applyAssociationSubscriptionStatus({
          depositId,
          providerStatus: response.status ?? "ACCEPTED",
          failureCode: response.failureReason?.failureCode,
          failureMessage: response.failureReason?.failureMessage
        });
        return { depositId, status: subscription?.status ?? "pending", providerStatus: response.status ?? "ACCEPTED", failureMessage: subscription?.failureMessage ?? null, endsAt: subscription?.endsAt ?? null, sourceAmount: quote.targetAmount, sourceCurrency: input.currency, amountXof: PRICING_PLANS.association.monthlyPrice };
      } catch (error) {
        return { depositId, status: "pending", providerStatus: "UNKNOWN", failureMessage: error instanceof Error ? error.message : "La demande est en cours de v\xE9rification.", endsAt: null, sourceAmount: quote.targetAmount, sourceCurrency: input.currency, amountXof: PRICING_PLANS.association.monthlyPrice };
      }
    }),
    associationPaymentStatus: protectedProcedure.input(z2.object({ depositId: z2.string().uuid() })).query(async ({ ctx, input }) => {
      let subscription = await getAssociationSubscriptionByDepositId(input.depositId);
      if (!subscription || subscription.userId !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND", message: "Abonnement introuvable." });
      if (subscription.status === "pending") {
        try {
          const lookup = await getPawaPayDeposit(input.depositId);
          if (lookup.status === "FOUND" && lookup.data) {
            subscription = await applyAssociationSubscriptionStatus({
              depositId: input.depositId,
              providerStatus: lookup.data.status,
              providerTransactionId: lookup.data.providerTransactionId,
              failureCode: lookup.data.failureReason?.failureCode,
              failureMessage: lookup.data.failureReason?.failureMessage
            }) ?? subscription;
          }
        } catch {
        }
      }
      return { depositId: subscription.depositId, status: subscription.status, providerStatus: subscription.providerStatus, failureMessage: subscription.failureMessage, endsAt: subscription.endsAt };
    })
  })
});

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    user = await sdk.authenticateRequest(opts.req);
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
  };
}

// server/pawapayWebhook.ts
function registerPawaPayWebhook(app) {
  app.post("/api/pawapay/callback", async (req, res) => {
    const payload = req.body;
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
          failureMessage: lookup.data.failureReason?.failureMessage
        };
        const contributionPayment = await getPawaPaymentByDepositId(payload.depositId);
        if (contributionPayment) await applyPawaPaymentStatus(statusInput);
        else await applyAssociationSubscriptionStatus(statusInput);
      }
      res.status(200).json({ received: true });
    } catch (error) {
      console.error("[pawaPay] \xC9chec du traitement de callback", error);
      res.status(500).json({ error: "Impossible de traiter le callback." });
    }
  });
  app.post("/api/pawapay/payout-callback", async (req, res) => {
    const payload = req.body;
    if (!payload.payoutId) {
      res.status(400).json({ error: "payoutId est requis." });
      return;
    }
    try {
      const lookup = await getPawaPayPayout(payload.payoutId);
      if (lookup.status === "FOUND" && lookup.data) {
        await applyCollectionWithdrawalStatus({
          payoutId: payload.payoutId,
          providerStatus: lookup.data.status,
          providerTransactionId: lookup.data.providerTransactionId,
          failureCode: lookup.data.failureReason?.failureCode,
          failureMessage: lookup.data.failureReason?.failureMessage
        });
      }
      res.status(200).json({ received: true });
    } catch (error) {
      console.error("[pawaPay] \xC9chec du traitement du callback payout", error);
      res.status(500).json({ error: "Impossible de traiter le callback payout." });
    }
  });
}

// server/_core/vite.ts
import express from "express";
import fs2 from "fs";
import { nanoid as nanoid2 } from "nanoid";
import path2 from "path";
import superjson2 from "superjson";
import { createServer as createViteServer } from "vite";

// shared/siteMeta.ts
var SITE_NAME = "Cotisation+";
var SITE_DESCRIPTION = "La solidarit\xE9, simplement organis\xE9e : cr\xE9ez, partagez et suivez vos collectes communautaires en FCFA.";

// vite.config.ts
import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import { vitePluginManusRuntime } from "vite-plugin-manus-runtime";
var PROJECT_ROOT = import.meta.dirname;
var LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
var MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024;
var TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6);
function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}
function trimLogFile(logPath, maxSize) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }
    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines = [];
    let keptBytes = 0;
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}
`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }
    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
  }
}
function writeToLogFile(source, entries) {
  if (entries.length === 0) return;
  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);
  const lines = entries.map((entry) => {
    const ts = (/* @__PURE__ */ new Date()).toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });
  fs.appendFileSync(logPath, `${lines.join("\n")}
`, "utf-8");
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}
function vitePluginManusDebugCollector() {
  return {
    name: "manus-debug-collector",
    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__manus__/debug-collector.js",
              defer: true
            },
            injectTo: "head"
          }
        ]
      };
    },
    configureServer(server) {
      server.middlewares.use("/__manus__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }
        const handlePayload = (payload) => {
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };
        const reqBody = req.body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }
        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });
        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    }
  };
}
var plugins = [react(), tailwindcss(), jsxLocPlugin(), vitePluginManusRuntime(), vitePluginManusDebugCollector()];
var vite_config_default = defineConfig({
  plugins,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets")
    }
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true
  },
  server: {
    host: true,
    allowedHosts: [
      ".manuspre.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      "localhost",
      "127.0.0.1"
    ],
    fs: {
      strict: true,
      deny: ["**/.*"]
    }
  }
});

// server/_core/vite.ts
var canonicalOrigin = (process.env.CANONICAL_ORIGIN ?? "").replace(/\/+$/, "");
var configuredSiteName = process.env.SITE_NAME ?? SITE_NAME;
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function clamp(value, limit) {
  const normalized = value.replace(/\s+/g, " ").trim();
  return normalized.length <= limit ? normalized : `${normalized.slice(0, limit - 1).trimEnd()}\u2026`;
}
function buildHeadTags(head) {
  const title = escapeHtml(clamp(head.title || configuredSiteName, 70));
  const description = escapeHtml(clamp((head.description || SITE_DESCRIPTION).replace(/[#*_`~]+/g, ""), 200));
  const canonical = head.canonicalPath && canonicalOrigin ? `${canonicalOrigin}${head.canonicalPath}` : void 0;
  const image = head.ogImage?.startsWith("/") ? canonicalOrigin ? `${canonicalOrigin}${head.ogImage}` : void 0 : head.ogImage;
  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<meta property="og:type" content="${head.ogType ?? "website"}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    `<meta property="og:locale" content="${escapeHtml(head.locale ?? "fr_FR")}" />`,
    `<meta property="og:site_name" content="${escapeHtml(configuredSiteName)}" />`,
    `<meta name="twitter:card" content="${image ? "summary_large_image" : "summary"}" />`,
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`
  ];
  if (canonical) tags.push(`<meta property="og:url" content="${escapeHtml(canonical)}" />`, `<link rel="canonical" href="${escapeHtml(canonical)}" />`);
  if (image) tags.push(`<meta property="og:image" content="${escapeHtml(image)}" />`, `<meta name="twitter:image" content="${escapeHtml(image)}" />`, `<meta property="og:image:alt" content="${escapeHtml(head.ogImageAlt ?? title)}" />`);
  if (head.ogType === "article" && head.publishedTime) tags.push(`<meta property="article:published_time" content="${escapeHtml(head.publishedTime)}" />`);
  if (head.ogType === "article" && head.modifiedTime) tags.push(`<meta property="article:modified_time" content="${escapeHtml(head.modifiedTime)}" />`);
  if (head.notFound || head.noindex) tags.push(`<meta name="robots" content="noindex, follow" />`);
  return tags.join("\n");
}
function composeHtml(template, appHtml, head, dehydratedState) {
  const serialized = JSON.stringify(superjson2.serialize(dehydratedState)).replace(/</g, "\\u003c");
  return template.replace("</body>", () => `<script>window.__RQ_STATE__ = ${serialized}</script></body>`).replace("<!--app-head-->", () => buildHeadTags(head)).replace("<!--app-html-->", () => appHtml);
}
function serveStatic(app) {
  const distPath = path2.resolve(import.meta.dirname, "..", "..", "public");
  if (!fs2.existsSync(distPath)) console.error("Could not find the build directory: make sure to build the client first");
  app.use((req, res, next) => {
    if (req.path === "/index.html") return res.redirect(301, "/");
    if (req.path !== "/" && /\/+$/.test(req.path)) return res.redirect(301, req.path.replace(/\/+$/, "") + req.originalUrl.slice(req.path.length));
    next();
  });
  app.use(express.static(distPath, { index: false, redirect: false }));
  app.use("*", async (req, res) => {
    const templatePath = path2.resolve(distPath, "index.html");
    const template = await fs2.promises.readFile(templatePath, "utf-8");
    const fallback = { title: configuredSiteName, description: SITE_DESCRIPTION };
    res.status(200).set("Cache-Control", "no-cache").type("html").end(composeHtml(template, "", fallback, {}));
  });
}

// server/_core/index.ts
function createApp() {
  const app = express2();
  const corsOptions = {
    origin: process.env.NODE_ENV === "production" ? true : ["http://localhost:3000", "http://localhost:5173", ".manuspre.computer", ".manus.computer"],
    credentials: true
  };
  app.use(cors(corsOptions));
  app.use(express2.json({ limit: "20mb" }));
  app.use(express2.urlencoded({ limit: "20mb", extended: true }));
  registerStorageProxy(app);
  registerOAuthRoutes(app);
  registerPawaPayWebhook(app);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  }
  return app;
}
var index_default = createApp();
async function startServer() {
  const app = createApp();
  const { createServer } = await import("http");
  const net = await import("net");
  function isPortAvailable(port2) {
    return new Promise((resolve) => {
      const server2 = net.createServer();
      server2.listen(port2, () => {
        server2.close(() => resolve(true));
      });
      server2.on("error", () => resolve(false));
    });
  }
  async function findAvailablePort(startPort = 3e3) {
    for (let port2 = startPort; port2 < startPort + 20; port2++) {
      if (await isPortAvailable(port2)) return port2;
    }
    throw new Error("No available port found");
  }
  const server = createServer(app);
  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);
  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });
}
startServer().catch(console.error);
export {
  createApp,
  index_default as default
};
