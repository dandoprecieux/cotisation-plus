-- Initial migration for Cotisation+ on Cloudflare D1
-- This migration converts the MySQL schema to SQLite-compatible format

-- ============================================
-- Users table
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    openId TEXT NOT NULL UNIQUE,
    name TEXT,
    email TEXT,
    loginMethod TEXT,
    role TEXT DEFAULT 'user' NOT NULL CHECK (role IN ('user', 'admin')),
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    lastSignedIn TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Organizer settings
-- ============================================
CREATE TABLE IF NOT EXISTS organizerSettings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    showContributorList BOOLEAN DEFAULT TRUE NOT NULL,
    showContributionMessages BOOLEAN DEFAULT TRUE NOT NULL,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Testimonials
-- ============================================
CREATE TABLE IF NOT EXISTS testimonials (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    rating INTEGER NOT NULL,
    message TEXT NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL CHECK (status IN ('pending', 'published', 'rejected')),
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Collections
-- ============================================
CREATE TABLE IF NOT EXISTS collections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizerId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    eventType TEXT NOT NULL CHECK (eventType IN ('obseques', 'mariage', 'bapteme', 'dot', 'tontine', 'autre')),
    customEventType TEXT,
    goalAmount INTEGER NOT NULL,
    commissionPercent INTEGER DEFAULT 3 NOT NULL,
    deadline TEXT,
    photoUrl TEXT,
    status TEXT DEFAULT 'active' NOT NULL CHECK (status IN ('active', 'closed')),
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Contributions
-- ============================================
CREATE TABLE IF NOT EXISTS contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    collectionId INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    commissionPercent INTEGER DEFAULT 3 NOT NULL,
    sourceAmount INTEGER,
    sourceCurrency TEXT,
    exchangeRateToXof TEXT,
    exchangeQuotedAt TEXT,
    contributorName TEXT NOT NULL,
    message TEXT,
    paymentId TEXT UNIQUE,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Pawa Payments
-- ============================================
CREATE TABLE IF NOT EXISTS pawaPayments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    depositId TEXT NOT NULL UNIQUE,
    collectionId INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    commissionPercent INTEGER DEFAULT 3 NOT NULL,
    sourceAmount INTEGER,
    sourceCurrency TEXT,
    exchangeRateToXof TEXT,
    exchangeQuotedAt TEXT,
    contributorName TEXT NOT NULL,
    message TEXT,
    phoneNumber TEXT NOT NULL,
    provider TEXT NOT NULL,
    country TEXT NOT NULL,
    currency TEXT NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL CHECK (status IN ('pending', 'completed', 'failed')),
    providerStatus TEXT NOT NULL,
    providerTransactionId TEXT,
    failureCode TEXT,
    failureMessage TEXT,
    completedAt TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Association Subscriptions
-- ============================================
CREATE TABLE IF NOT EXISTS associationSubscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    depositId TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    phoneNumber TEXT NOT NULL,
    provider TEXT NOT NULL,
    country TEXT NOT NULL,
    currency TEXT NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL CHECK (status IN ('pending', 'active', 'failed')),
    providerStatus TEXT NOT NULL,
    providerTransactionId TEXT,
    failureCode TEXT,
    failureMessage TEXT,
    startsAt TEXT,
    endsAt TEXT,
    activatedAt TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Mobile Money Destinations
-- ============================================
CREATE TABLE IF NOT EXISTS mobileMoneyDestinations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    userId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    country TEXT NOT NULL,
    currency TEXT NOT NULL,
    provider TEXT NOT NULL,
    phoneNumber TEXT NOT NULL,
    status TEXT DEFAULT 'pending' NOT NULL CHECK (status IN ('pending', 'verified', 'disabled')),
    verifiedAt TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Collection Withdrawals
-- ============================================
CREATE TABLE IF NOT EXISTS collectionWithdrawals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    collectionId INTEGER NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
    organizerId INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    destinationId INTEGER NOT NULL REFERENCES mobileMoneyDestinations(id) ON DELETE RESTRICT,
    payoutId TEXT NOT NULL UNIQUE,
    amount INTEGER NOT NULL,
    payoutFeeAmount INTEGER DEFAULT 0 NOT NULL,
    currency TEXT NOT NULL,
    country TEXT NOT NULL,
    provider TEXT NOT NULL,
    phoneNumber TEXT NOT NULL,
    status TEXT DEFAULT 'pending_review' NOT NULL CHECK (status IN ('pending_review', 'accepted', 'processing', 'completed', 'failed', 'cancelled')),
    providerStatus TEXT NOT NULL,
    providerTransactionId TEXT,
    failureCode TEXT,
    failureMessage TEXT,
    requestedAt TEXT DEFAULT CURRENT_TIMESTAMP,
    acceptedAt TEXT,
    completedAt TEXT,
    createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
    updatedAt TEXT DEFAULT CURRENT_TIMESTAMP
);