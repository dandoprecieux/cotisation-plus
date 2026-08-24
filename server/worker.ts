/**
 * Cloudflare Workers - Cotisation+ Backend
 * Migrated from Express.js to Workers-native implementation
 */

import { createRequestHandler } from './services/request-handler';
import { setupRoutes } from './routes';
import { supabaseAuth } from './services/auth';
import { database } from './services/database';
import { apiMiddleware } from './middleware/api';

export interface Env {
  APP_ID: string;
  OAUTH_SERVER_URL: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  DATABASE_URL: string;
  DB: D1Database;
  AUTH_KV: KVNamespace;
  SESSIONS_KV: KVNamespace;
  R2_BUCKET: R2Bucket;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      // Initialize services
      database.init(env.DB);
      supabaseAuth.init(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, env.SUPABASE_SERVICE_ROLE_KEY);

      // Apply middleware
      const requestWithAuth = await apiMiddleware(request, env);

      // Handle request
      const response = await createRequestHandler(requestWithAuth, env, ctx);

      return response;
    } catch (error) {
      console.error('[Worker Error]', error);
      return new Response(JSON.stringify({ error: 'Internal server error' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  },

  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    // Handle cron jobs
    const scheduledAt = new Date(controller.schedulededAt);
    const hour = scheduledAt.getUTCHours();

    if (hour === 2) {
      // Daily backup at 2 AM UTC
      await handleDailyBackup(env, ctx);
    }
  },

  async queue(batch: MessageBatch, env: Env, ctx: ExecutionContext): Promise<void> {
    for (const message of batch.messages) {
      try {
        await processQueueMessage(message, env);
        message.accept();
      } catch (error) {
        console.error('[Queue Error]', error);
        message.reject();
      }
    }
  }
}

async function handleDailyBackup(env: Env, ctx: ExecutionContext): Promise<void> {
  ctx.waitUntil(backupDatabase(env));
}

async function backupDatabase(env: Env): Promise<void> {
  // Implement backup logic using D1
  console.log('[Backup] Starting daily backup...');
}

async function processQueueMessage(message: any, env: Env): Promise<void> {
  // Process queued messages
  console.log('[Queue] Processing:', message.body);
}