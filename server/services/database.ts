/**
 * Database Service for Cloudflare D1
 */

import { drizzle } from 'drizzle-orm/d1';
import type { D1Database } from '@cloudflare/workers-types';
import type { NodePgQueryResult } from 'neon';
import * as schema from '../../drizzle/schema';

class DatabaseService {
  private db: ReturnType<typeof drizzle> | null = null;

  init(db: D1Database) {
    this.db = drizzle(db, { schema });
    console.log('[Database] Initialized with D1');
  }

  getDb() {
    if (!this.db) {
      throw new Error('Database not initialized. Call init() first.');
    }
    return this.db;
  }

  // Query methods will be added based on your existing db.ts
}

export const database = new DatabaseService();