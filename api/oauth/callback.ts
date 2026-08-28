/**
 * Vercel Function: OAuth Callback Redirect
 * Redirects to the Cloudflare Worker which handles the full OAuth flow
 */

export default async function callback(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const workerUrl = process.env.VITE_WORKER_URL || 'https://cotisation-plus.dahoundoprecieux414.workers.dev';

  const params = new URLSearchParams();
  if (code) params.set('code', code);
  if (state) params.set('state', state);

  return Response.redirect(`${workerUrl}/api/auth/callback?${params.toString()}`, 302);
}
