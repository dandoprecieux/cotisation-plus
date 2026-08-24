import { boolean, decimal, int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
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
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const organizerSettings = mysqlTable("organizerSettings", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  showContributorList: boolean("showContributorList").default(true).notNull(),
  showContributionMessages: boolean("showContributionMessages").default(true).notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type OrganizerSettings = typeof organizerSettings.$inferSelect;
export type InsertOrganizerSettings = typeof organizerSettings.$inferInsert;

export const testimonials = mysqlTable("testimonials", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  rating: int("rating").notNull(),
  message: text("message").notNull(),
  status: mysqlEnum("status", ["pending", "published", "rejected"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type Testimonial = typeof testimonials.$inferSelect;
export type InsertTestimonial = typeof testimonials.$inferInsert;

export const collections = mysqlTable("collections", {
  id: int("id").autoincrement().primaryKey(),
  organizerId: int("organizerId")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  slug: varchar("slug", { length: 96 }).notNull().unique(),
  title: varchar("title", { length: 160 }).notNull(),
  description: text("description").notNull(),
  eventType: mysqlEnum("eventType", ["obseques", "mariage", "bapteme", "dot", "tontine", "autre"])
    .notNull(),
  customEventType: varchar("customEventType", { length: 100 }),
  goalAmount: int("goalAmount").notNull(),
  commissionPercent: int("commissionPercent").default(3).notNull(),
  deadline: timestamp("deadline"),
  photoUrl: varchar("photoUrl", { length: 1024 }),
  status: mysqlEnum("status", ["active", "closed"]).default("active").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const contributions = mysqlTable("contributions", {
  id: int("id").autoincrement().primaryKey(),
  collectionId: int("collectionId")
    .notNull()
    .references(() => collections.id, { onDelete: "cascade" }),
  amount: int("amount").notNull(),
  commissionPercent: int("commissionPercent").default(3).notNull(),
  sourceAmount: int("sourceAmount"),
  sourceCurrency: varchar("sourceCurrency", { length: 3 }),
  exchangeRateToXof: decimal("exchangeRateToXof", { precision: 18, scale: 8 }),
  exchangeQuotedAt: timestamp("exchangeQuotedAt"),
  contributorName: varchar("contributorName", { length: 120 }).notNull(),
  message: text("message"),
  paymentId: varchar("paymentId", { length: 36 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const pawaPayments = mysqlTable("pawaPayments", {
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
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const associationSubscriptions = mysqlTable("associationSubscriptions", {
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
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const mobileMoneyDestinations = mysqlTable("mobileMoneyDestinations", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  country: varchar("country", { length: 3 }).notNull(),
  currency: varchar("currency", { length: 3 }).notNull(),
  provider: varchar("provider", { length: 64 }).notNull(),
  phoneNumber: varchar("phoneNumber", { length: 24 }).notNull(),
  status: mysqlEnum("status", ["pending", "verified", "disabled"]).default("pending").notNull(),
  verifiedAt: timestamp("verifiedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const collectionWithdrawals = mysqlTable("collectionWithdrawals", {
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
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Collection = typeof collections.$inferSelect;
export type InsertCollection = typeof collections.$inferInsert;
export type Contribution = typeof contributions.$inferSelect;
export type InsertContribution = typeof contributions.$inferInsert;
export type PawaPayment = typeof pawaPayments.$inferSelect;
export type InsertPawaPayment = typeof pawaPayments.$inferInsert;
export type AssociationSubscription = typeof associationSubscriptions.$inferSelect;
export type InsertAssociationSubscription = typeof associationSubscriptions.$inferInsert;
export type MobileMoneyDestination = typeof mobileMoneyDestinations.$inferSelect;
export type InsertMobileMoneyDestination = typeof mobileMoneyDestinations.$inferInsert;
export type CollectionWithdrawal = typeof collectionWithdrawals.$inferSelect;
export type InsertCollectionWithdrawal = typeof collectionWithdrawals.$inferInsert;
