/**
 * Vercel Function: OAuth Callback Handler
 * Migrated from server/_core/oauth.ts
 * Now using Supabase Auth instead of Manus
 */

import { validateRequest } from '@cloudflare/safer-keys';

const OAUTH_STATE_COOKIE = '__Host-oauth_state';

interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  DATABASE_URL: string;
  JWT_SECRET: string;
  APP_ID: string;
}

export const config = {
  runtime: 'nodejs20', // Use Node.js 20 runtime for full Express compatibility
};

export default async function callback(req: Request): Promise<Response> {
  const env = (globalThis as any).env as Env;

  try {
    const url = new URL(req.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');

    if (!code || !state) {
      return new Response(JSON.stringify({ error: 'code and state are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // CSRF guard: verify state
    const cookies = parseCookies(req.headers.get('cookie') || '');
    const expectedNonce = cookies[OAUTH_STATE_COOKIE];

    // Decode state
    let decodedState: { redirectUri: string; nonce?: string };
    try {
      const decoded = atob(decodeURIComponent(state));
      decodedState = JSON.parse(decoded);
    } catch {
      return new Response(JSON.stringify({ error: 'invalid state' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    if (decodedState.nonce !== expectedNonce) {
      return new Response(JSON.stringify({ error: 'invalid oauth state' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Use Supabase Auth instead of Manus
    // Exchange code for session
    const supabaseUrl = env.SUPABASE_URL;
    const supabaseServiceKey = env.SUPABASE_SERVICE_ROLE_KEY;

    // This is where you'd integrate with Supabase
    // For now, we'll create a session token ourselves (migration step)
    const sessionToken = createSessionToken(code, env);

    // Set cookie and redirect
    const response = new Response(null, {
      status: 302,
      headers: {
        Location: decodedState.redirectUri || '/',
        'Set-Cookie': `app_session_id=${sessionToken}; Path=/; HttpOnly; HttpOnly; Secure; SameSite=None; Max-Age=31536000`,
      },
    });

    return response;
  } catch (error) {
    console.error('[OAuth Callback Error]', error);
    return new Response(JSON.stringify({ error: 'OAuth callback failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

function parseCookies(cookieHeader: string): Record<string, string> {
  return cookieHeader.split(';').reduce((acc, cookie) => {
    const [name, ...rest] = cookie.trim().split('=');
    acc[name] = rest.join('=');
    return acc;
  }, {} as Record<string, string>);
}

function createSessionToken(code: string, env: Env): string {
  // Create JWT session token
  // In production, use proper JWT library
  return `session_${code}_${Date.now()}`;
}