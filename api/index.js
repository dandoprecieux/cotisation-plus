// Proxy all unmatched API requests to the Cloudflare Worker
const WORKER_URL = process.env.VITE_WORKER_URL || 'https://cotisation-plus.dahoundoprecieux414.workers.dev';

export default async function handler(request) {
  const url = new URL(request.url);
  const workerPath = `${WORKER_URL}${url.pathname}${url.search}`;

  const headers = new Headers(request.headers);
  headers.set('host', new URL(WORKER_URL).host);

  const proxyRequest = new Request(workerPath, {
    method: request.method,
    headers,
    body: request.method !== 'GET' && request.method !== 'HEAD' ? await request.arrayBuffer() : undefined,
  });

  try {
    const response = await fetch(proxyRequest);
    const responseHeaders = new Headers(response.headers);
    responseHeaders.set('access-control-allow-origin', '*');
    responseHeaders.set('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
    responseHeaders.set('access-control-allow-headers', 'Content-Type, Authorization');

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: 'Worker proxy error', message: error.message }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'access-control-allow-origin': '*' },
    });
  }
}