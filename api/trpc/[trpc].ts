/**
 * Vercel Function: tRPC API endpoint
 * Converts Express tRPC to Vercel Serverless Function
 */

import { createNextFunction } from '@vercel/task-runtime';
import { appRouter } from '../../../server/routers';
import { createContext } from '../../../server/_core/context';

export default async function handler(req: Request): Promise<Response> {
  try {
    // Parse the URL and method
    const url = new URL(req.url);
    const method = req.method;

    // Create tRPC context
    const context = await createContext({
      req: {
        headers: Object.fromEntries(req.headers.entries()),
        cookies: parseCookies(req.headers.get('cookie') || ''),
        query: Object.fromEntries(url.searchParams.entries()),
        url: url.pathname,
      } as any,
      res: {} as any,
    });

    // Handle via tRPC
    // This requires @trpc/server adaptation for serverless

    return new Response(JSON.stringify({ error: 'tRPC endpoint - see full implementation' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('[API Error]', error);
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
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