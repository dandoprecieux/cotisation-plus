/**
 * Cloudflare Workers - Cotisation+ Backend
 * Uses D1 database, Supabase Auth, and KV storage
 */

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  JWT_SECRET: string;
  DB: D1Database;
  AUTH_KV: KVNamespace;
  SESSIONS_KV: KVNamespace;
  PAWAPAY_API_TOKEN: string;
  PAWAPAY_BASE_URL: string;
  VITE_FRONTEND_URL: string;
  VITE_WORKER_URL: string;
}

interface RequestWithUser extends Request {
  user?: {
    id: number;
    openId: string;
    name: string;
    email: string | null;
    role: string;
  };
}

function corsHeaders(origin: string = '*') {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Credentials': 'true',
  };
}

async function verifyAuth(request: Request, env: Env): Promise<{ authenticated: boolean; user?: any }> {
  const authHeader = request.headers.get('Authorization');
  const cookieHeader = request.headers.get('Cookie');
  let token: string | null = null;

  if (authHeader?.startsWith('Bearer ')) {
    token = authHeader.slice(7);
  } else if (cookieHeader) {
    const cookies = cookieHeader.split(';').reduce((acc, cookie) => {
      const [name, ...rest] = cookie.trim().split('=');
      acc[name] = rest.join('=');
      return acc;
    }, {} as Record<string, string>);
    token = cookies['app_session_id'] || null;
  }

  if (!token) return { authenticated: false };

  try {
    const userResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: { 'Authorization': `Bearer ${token}`, 'apikey': env.SUPABASE_ANON_KEY },
    });
    if (!userResponse.ok) return { authenticated: false };

    const supabaseUser = await userResponse.json() as any;
    let user = await env.DB.prepare(
      'SELECT id, openId, name, email, role, createdAt, updatedAt, lastSignedIn FROM users WHERE openId = ?'
    ).bind(supabaseUser.id).first();

    if (!user) {
      const now = new Date().toISOString();
      await env.DB.prepare(
        `INSERT INTO users (openId, name, email, loginMethod, role, createdAt, updatedAt, lastSignedIn)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        supabaseUser.id,
        supabaseUser.user_metadata?.full_name || supabaseUser.email?.split('@')[0] || 'User',
        supabaseUser.email,
        'supabase',
        'user',
        now, now, now
      ).run();
      user = await env.DB.prepare(
        'SELECT id, openId, name, email, role, createdAt, updatedAt, lastSignedIn FROM users WHERE openId = ?'
      ).bind(supabaseUser.id).first();
    } else {
      await env.DB.prepare('UPDATE users SET lastSignedIn = ? WHERE id = ?').bind(new Date().toISOString(), user.id).run();
    }

    return { authenticated: true, user };
  } catch (error) {
    console.error('[Auth Error]', error);
    return { authenticated: false };
  }
}

function isAdmin(user: any): boolean {
  return user?.role === 'admin';
}

async function getBody(request: Request): Promise<any> {
  try { return await request.json(); } catch { return {}; }
}

async function getLatestContributions(env: Env, collectionId: number, limit = 5): Promise<any[]> {
  const rows = await env.DB.prepare(
    `SELECT co.id, co.contributorName, co.amount, co.message, co.createdAt,
            p.status as paymentStatus
     FROM contributions co
     LEFT JOIN pawaPayments p ON co.paymentId = p.depositId
     WHERE co.collectionId = ?
     ORDER BY co.createdAt DESC
     LIMIT ?`
  ).bind(collectionId, limit).all();
  return (rows.results || []).map((r: any) => ({
    id: r.id,
    contributorName: r.contributorName,
    amount: r.amount,
    message: r.message,
    createdAt: r.createdAt,
  }));
}

async function getCollectionSummary(env: Env, collectionId: number): Promise<{ totalCollected: number; contributorCount: number }> {
  const summary = await env.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN p.status = 'completed' THEN p.amount ELSE 0 END), 0) as totalCollected,
            COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.id END) as contributorCount
     FROM pawaPayments p
     WHERE p.collectionId = ?`
  ).bind(collectionId).first();
  return {
    totalCollected: Number(summary?.totalCollected || 0),
    contributorCount: Number(summary?.contributorCount || 0),
  };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '*';
    const cors = corsHeaders(origin === 'null' ? '*' : origin);

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: cors });
    }

    try {
      const { pathname } = url;

      if (pathname.startsWith('/api/pawapay/')) return handlePawaPayWebhookRoutes(request, env, pathname, cors);
      if (pathname.startsWith('/api/auth/')) return handleAuthRoutes(request, env, pathname, cors);
      if (pathname.startsWith('/api/public/')) return handlePublicRoutes(request, env, pathname, cors);

       if (pathname.startsWith('/api/oauth/callback')) return handleAuthRoutes(request, env, pathname, cors);
      const authResult = await verifyAuth(request, env);
      if (!authResult.authenticated) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
        });
      }

      const authedRequest = request as RequestWithUser;
      authedRequest.user = authResult.user;

      if (pathname.startsWith('/api/collections')) return handleCollectionRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/contributions')) return handleContributionRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/withdrawals')) return handleWithdrawalRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/testimonials')) return handleTestimonialRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/settings')) return handleSettingsRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/subscriptions')) return handleSubscriptionRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/payments')) return handlePaymentRoutes(authedRequest, env, pathname, cors);
      if (pathname.startsWith('/api/admin')) {
        if (!isAdmin(authResult.user)) {
          return new Response(JSON.stringify({ error: 'Forbidden' }), {
            status: 403, headers: { ...cors, 'Content-Type': 'application/json' },
          });
        }
        return handleAdminRoutes(authedRequest, env, pathname, cors);
      }

      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    } catch (error) {
      console.error('[Worker Error]', error);
      return new Response(JSON.stringify({ error: 'Internal server error', details: String(error) }), {
        status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
  },
};

async function handleAuthRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  const callbackUrl = `${env.VITE_WORKER_URL}/api/oauth/callback`;

  if ((pathname === '/api/auth/callback' || pathname === '/api/oauth/callback') && request.method === 'GET') {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const error = url.searchParams.get('error');
    const appOrigin = env.VITE_FRONTEND_URL;
    if (error) return Response.redirect(appOrigin + '/?error=auth_denied', 302);
    if (!code) return Response.redirect(appOrigin + '/?error=no_code', 302);

    try {
      const tokenResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=authorization_code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'apikey': env.SUPABASE_ANON_KEY },
        body: JSON.stringify({ auth_code: code, redirect_to: callbackUrl }),
      });
      if (!tokenResponse.ok) {
        console.error('[Auth Callback] Token exchange failed:', await tokenResponse.text());
        return Response.redirect(`${env.VITE_FRONTEND_URL}/?error=token_failed`, 302);
      }
      const tokens = await tokenResponse.json() as any;
      const cookieOptions = `app_session_id=${tokens.access_token}; Path=/; HttpOnly; SameSite=None; Secure; Max-Age=31536000`;
      return new Response(null, {
        status: 302,
        // Redirect with token in query string for the client to store in sessionStorage
        headers: { Location: `${appOrigin}/?auth_token=${tokens.access_token}`, 'Set-Cookie': cookieOptions },
      });
    } catch (error) {
      console.error('[Auth Callback] Error:', error);
        return Response.redirect(`${env.VITE_FRONTEND_URL}/?error=callback_failed`, 302);
    }
  }

  if (pathname === '/api/auth/login' && request.method === 'GET') {
    const supabaseAuthUrl = `${env.SUPABASE_URL}/auth/v1/authorize?provider=google&response_type=code&redirect_to=${encodeURIComponent(callbackUrl)}`;
    const appOrigin = env.VITE_FRONTEND_URL;
    return Response.redirect(supabaseAuthUrl, 302);
  }

  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    return new Response(JSON.stringify({ success: true }), {
      headers: {
        ...cors, 'Content-Type': 'application/json',
        'Set-Cookie': 'app_session_id=; Path=/; HttpOnly; Max-Age=0',
      },
    });
  }

  if (pathname === '/api/auth/me' && request.method === 'GET') {
    const authResult = await verifyAuth(request, env);
    if (!authResult.authenticated) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(authResult.user), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handlePublicRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/public/collections' && request.method === 'GET') {
    const collections = await env.DB.prepare(
      `SELECT c.id, c.slug, c.title, c.description, c.eventType, c.goalAmount,
              c.commissionPercent, c.deadline, c.photoUrl, c.status, c.createdAt,
              u.name as organizerName,
              COALESCE(SUM(CASE WHEN p.status = 'completed' THEN p.amount ELSE 0 END), 0) as totalCollected,
              COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.id END) as contributorCount
       FROM collections c
       LEFT JOIN users u ON c.organizerId = u.id
       LEFT JOIN pawaPayments p ON p.collectionId = c.id AND p.status = 'completed'
       WHERE c.status = 'active'
       GROUP BY c.id
       ORDER BY c.createdAt DESC`
    ).all();
    const results = (collections.results || []) as any[];
    for (const col of results) {
      col.latestContributions = await getLatestContributions(env, col.id, 5);
    }
    return new Response(JSON.stringify(results), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/public\/collections\/[^/]+$/) && request.method === 'GET') {
    const slug = pathname.split('/').pop()!;
    const collection = await env.DB.prepare(
      `SELECT c.*, u.name as organizerName, u.email as organizerEmail
       FROM collections c
       LEFT JOIN users u ON c.organizerId = u.id
       WHERE c.slug = ? AND c.status = 'active'`
    ).bind(slug).first();
    if (!collection) {
      return new Response(JSON.stringify({ error: 'Collection not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    const summary = await getCollectionSummary(env, Number(collection.id));
    const latestContributions = await getLatestContributions(env, Number(collection.id), 5);
    return new Response(JSON.stringify({ ...collection, ...summary, latestContributions }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/public/testimonials' && request.method === 'GET') {
    const testimonials = await env.DB.prepare(
      `SELECT t.rating, t.message, t.createdAt, u.name as userName
       FROM testimonials t
       LEFT JOIN users u ON t.userId = u.id
       WHERE t.status = 'published'
       ORDER BY t.createdAt DESC
       LIMIT 6`
    ).all();
    return new Response(JSON.stringify(testimonials.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleCollectionRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  const user = (request as RequestWithUser).user!;
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/collections' && request.method === 'GET') {
    const collections = await env.DB.prepare(
      `SELECT c.*,
              COALESCE(SUM(CASE WHEN p.status = 'completed' THEN p.amount ELSE 0 END), 0) as totalCollected,
              COUNT(DISTINCT CASE WHEN p.status = 'completed' THEN p.id END) as contributorCount
       FROM collections c
       LEFT JOIN pawaPayments p ON p.collectionId = c.id
       WHERE c.organizerId = ?
       GROUP BY c.id
       ORDER BY c.createdAt DESC`
    ).bind(user.id).all();
    const results = (collections.results || []) as any[];
    for (const col of results) {
      col.latestContributions = await getLatestContributions(env, col.id, 5);
    }
    return new Response(JSON.stringify(results), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/collections\/by-slug\/[^/]+$/) && request.method === 'GET') {
    const slug = pathname.split('/').pop()!;
    const collection = await env.DB.prepare(
      'SELECT * FROM collections WHERE slug = ? AND organizerId = ?'
    ).bind(slug, user.id).first();
    if (!collection) {
      return new Response(JSON.stringify({ error: 'Collection not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    const summary = await getCollectionSummary(env, Number(collection.id));
    const latestContributions = await getLatestContributions(env, Number(collection.id), 5);
    return new Response(JSON.stringify({ ...collection, ...summary, latestContributions }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/collections' && request.method === 'POST') {
    const body = await getBody(request);
    const slug = body.slug || `collection-${Date.now()}`;
    const result = await env.DB.prepare(
      `INSERT INTO collections (organizerId, slug, title, description, eventType, customEventType, goalAmount, commissionPercent, deadline, photoUrl, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(user.id, slug, body.title, body.description, body.eventType, body.customEventType || null,
      body.goalAmount, body.commissionPercent || 3, body.deadline || null, body.photoUrl || null, 'active'
    ).run();
    const newCollection = await env.DB.prepare('SELECT * FROM collections WHERE id = ?').bind(result.meta.last_row_id).first();
    return new Response(JSON.stringify(newCollection), {
      status: 201, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/collections\/\d+$/) && request.method === 'GET') {
    const id = pathname.split('/').pop()!;
    const collection = await env.DB.prepare(
      'SELECT * FROM collections WHERE id = ? AND organizerId = ?'
    ).bind(id, user.id).first();
    if (!collection) {
      return new Response(JSON.stringify({ error: 'Collection not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    const summary = await getCollectionSummary(env, Number(collection.id));
    const latestContributions = await getLatestContributions(env, Number(collection.id), 5);
    return new Response(JSON.stringify({ ...collection, ...summary, latestContributions }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/collections\/\d+$/) && request.method === 'PUT') {
    const id = pathname.split('/').pop()!;
    const body = await getBody(request);
    await env.DB.prepare(
      `UPDATE collections SET title = ?, description = ?, goalAmount = ?, deadline = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
       WHERE id = ? AND organizerId = ?`
    ).bind(body.title, body.description, body.goalAmount, body.deadline || null, body.status || 'active', id, user.id).run();
    const updated = await env.DB.prepare('SELECT * FROM collections WHERE id = ?').bind(id).first();
    return new Response(JSON.stringify(updated), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/collections\/\d+$/) && request.method === 'DELETE') {
    const id = pathname.split('/').pop()!;
    const payments = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM pawaPayments WHERE collectionId = ?'
    ).bind(id).first();
    if (payments && Number(payments.count) > 0) {
      return new Response(JSON.stringify({ error: 'Cannot delete collection with financial activity' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    await env.DB.prepare('DELETE FROM collections WHERE id = ? AND organizerId = ?').bind(id, user.id).run();
    return new Response(JSON.stringify({ success: true }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/collections\/\d+\/status$/) && request.method === 'POST') {
    const id = pathname.split('/').slice(-2, -1)[0];
    const body = await getBody(request);
    await env.DB.prepare('UPDATE collections SET status = ? WHERE id = ? AND organizerId = ?')
      .bind(body.status, id, user.id).run();
    const updated = await env.DB.prepare('SELECT * FROM collections WHERE id = ?').bind(id).first();
    return new Response(JSON.stringify(updated), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleContributionRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname.match(/^\/api\/contributions\/\d+$/) && request.method === 'GET') {
    const collectionId = pathname.split('/').pop()!;
    const contributions = await env.DB.prepare(
      `SELECT co.id, co.collectionId, co.amount, co.commissionPercent, co.sourceAmount, co.sourceCurrency,
              co.contributorName, co.message, co.paymentId, co.createdAt,
              p.status as paymentStatus, p.providerTransactionId
       FROM contributions co
       LEFT JOIN pawaPayments p ON co.paymentId = p.depositId
       WHERE co.collectionId = ?
       ORDER BY co.createdAt DESC`
    ).bind(collectionId).all();
    return new Response(JSON.stringify(contributions.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/contributions/initiate' && request.method === 'POST') {
    const body = await getBody(request);
    const depositId = `dep_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await env.DB.prepare(
      `INSERT INTO pawaPayments (depositId, collectionId, amount, commissionPercent, contributorName, message, phoneNumber, provider, country, currency, status, providerStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'CREATED')`
    ).bind(depositId, body.collectionId || body.slug, body.amount, body.commissionPercent || 3,
      body.contributorName, body.message || '', body.phoneNumber, body.provider, body.country, body.currency
    ).run();
    return new Response(JSON.stringify({ depositId, status: 'pending' }), {
      status: 201, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/contributions/payment' && request.method === 'POST') {
    const body = await getBody(request);
    const payment = await env.DB.prepare(
      'SELECT * FROM pawaPayments WHERE depositId = ?'
    ).bind(body.depositId).first();
    if (!payment) {
      return new Response(JSON.stringify({ error: 'Payment not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    await env.DB.prepare(
      `UPDATE pawaPayments SET providerStatus = ?, status = ?, providerTransactionId = ?, completedAt = CURRENT_TIMESTAMP
       WHERE depositId = ?`
    ).bind(body.providerStatus || 'COMPLETED', body.providerStatus === 'COMPLETED' ? 'completed' : 'failed',
      body.providerTransactionId || null, body.depositId
    ).run();
    if (body.providerStatus === 'COMPLETED') {
      await env.DB.prepare(
        `INSERT INTO contributions (collectionId, amount, commissionPercent, contributorName, message, paymentId)
         VALUES (?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE paymentId = VALUES(paymentId)`
      ).bind(payment.collectionId, payment.amount, payment.commissionPercent,
        payment.contributorName, payment.message, payment.depositId
      ).run();
    }
    const updated = await env.DB.prepare('SELECT * FROM pawaPayments WHERE depositId = ?').bind(body.depositId).first();
    return new Response(JSON.stringify(updated), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/contributions/quote' && request.method === 'POST') {
    const body = await getBody(request);
    const rate = body.sourceCurrency === 'XOF' ? 1 : 650;
    const xofAmount = Math.round(body.sourceAmount * rate);
    return new Response(JSON.stringify({
      sourceAmount: body.sourceAmount,
      sourceCurrency: body.sourceCurrency,
      targetAmount: xofAmount,
      targetCurrency: 'XOF',
      exchangeRate: String(rate),
      quotedAt: new Date().toISOString(),
    }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handlePaymentRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/payments/options' && request.method === 'GET') {
    const options = await env.DB.prepare(
      `SELECT DISTINCT country, currency, provider, MIN(amount) as minAmount, MAX(amount) as maxAmount FROM pawaPayments`
    ).all();
    const results = (options.results || []).map((r: any) => ({
      ...r,
      countryName: r.country,
      providerName: r.provider,
      dialCode: r.country === 'SN' ? '+221' : r.country === 'CI' ? '+225' : r.country === 'ML' ? '+223' : r.country === 'BF' ? '+226' : r.country === 'BJ' ? '+229' : r.country === 'TG' ? '+228' : r.country === 'GN' ? '+224' : r.country === 'CM' ? '+237' : '',
    }));
    return new Response(JSON.stringify(results), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname.match(/^\/api\/payments\/deposits\/[^/]+$/) && request.method === 'GET') {
    const depositId = pathname.split('/').pop()!;
    const deposit = await env.DB.prepare(
      'SELECT * FROM pawaPayments WHERE depositId = ?'
    ).bind(depositId).first();
    if (!deposit) {
      return new Response(JSON.stringify({ error: 'Deposit not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(deposit), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleWithdrawalRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  const user = (request as RequestWithUser).user!;
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/withdrawals/overview' && request.method === 'GET') {
    const url = new URL(request.url);
    const slug = url.searchParams.get('slug');

    let collectionId: number | null = null;
    if (slug) {
      const collection = await env.DB.prepare(
        'SELECT id FROM collections WHERE slug = ? AND organizerId = ?'
      ).bind(slug, user.id).first();
      collectionId = collection ? Number(collection.id) : null;
    }

    const whereClause = collectionId ? 'WHERE w.collectionId = ?' : `WHERE w.organizerId = ?`;
    const bindParams = collectionId ? [collectionId] : [user.id];

    const withdrawals = await env.DB.prepare(
      `SELECT w.id, w.amount, w.payoutFeeAmount, w.currency, w.status, w.requestedAt,
              c.title as collectionTitle, c.slug as collectionSlug
       FROM collectionWithdrawals w
       LEFT JOIN collections c ON w.collectionId = c.id
       ${whereClause}
       ORDER BY w.requestedAt DESC`
    ).bind(...bindParams).all();

    const destinations = await env.DB.prepare(
      `SELECT d.id, d.provider, d.phoneNumber, d.country, d.currency, d.status
       FROM mobileMoneyDestinations d
       WHERE d.userId = ?
       ORDER BY d.createdAt DESC`
    ).bind(user.id).all();

    let grossConfirmedAmount = 0;
    let platformCommissionAmount = 0;
    let reservedWithdrawalAmount = 0;
    let safetyHoldAmount = 0;
    let safetyHoldCount = 0;

    if (collectionId) {
      const confirmedPayments = await env.DB.prepare(
        `SELECT COALESCE(SUM(p.amount), 0) as total,
                COALESCE(SUM(p.amount * p.commissionPercent / 100), 0) as commission,
                COUNT(*) as count
         FROM pawaPayments p
         WHERE p.collectionId = ? AND p.status = 'completed'`
      ).bind(collectionId).first();

      grossConfirmedAmount = Number(confirmedPayments?.total || 0);
      platformCommissionAmount = Number(confirmedPayments?.commission || 0);

      const reserved = await env.DB.prepare(
        `SELECT COALESCE(SUM(w.amount + w.payoutFeeAmount), 0) as reserved
         FROM collectionWithdrawals w
         WHERE w.collectionId = ? AND w.status IN ('pending_review', 'processing')`
      ).bind(collectionId).first();
      reservedWithdrawalAmount = Number(reserved?.reserved || 0);
    }

    const payoutFeeAmount = 500;

    const availableBalance = Math.max(0, grossConfirmedAmount - platformCommissionAmount - reservedWithdrawalAmount);

    return new Response(JSON.stringify({
      availableBalance,
      grossConfirmedAmount,
      platformCommissionAmount,
      payoutFeeAmount,
      reservedWithdrawalAmount,
      safetyHoldAmount,
      safetyHoldCount,
      nextAvailableAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      destinations: destinations.results || [],
      withdrawals: (withdrawals.results || []).map((w: any) => ({
        id: w.id,
        amount: w.amount,
        currency: w.currency,
        status: w.status,
      })),
    }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/withdrawals/register-destination' && request.method === 'POST') {
    const body = await getBody(request);
    const result = await env.DB.prepare(
      `INSERT INTO mobileMoneyDestinations (userId, country, currency, provider, phoneNumber, status)
       VALUES (?, ?, ?, ?, ?, 'pending')`
    ).bind(user.id, body.country, body.currency, body.provider, body.phoneNumber).run();
    const destination = await env.DB.prepare(
      'SELECT * FROM mobileMoneyDestinations WHERE id = ?'
    ).bind(result.meta.last_row_id).first();
    return new Response(JSON.stringify(destination), {
      status: 201, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/withdrawals/request' && request.method === 'POST') {
    const body = await getBody(request);
    const collection = await env.DB.prepare(
      'SELECT id FROM collections WHERE slug = ? AND organizerId = ?'
    ).bind(body.slug, user.id).first();
    if (!collection) {
      return new Response(JSON.stringify({ error: 'Collection not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const destination = await env.DB.prepare(
      'SELECT * FROM mobileMoneyDestinations WHERE id = ? AND userId = ?'
    ).bind(body.destinationId, user.id).first();
    if (!destination) {
      return new Response(JSON.stringify({ error: 'Destination not found' }), {
        status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }

    const payoutId = `payout_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await env.DB.prepare(
      `INSERT INTO collectionWithdrawals (collectionId, organizerId, destinationId, payoutId, amount, payoutFeeAmount, currency, country, provider, phoneNumber, status, providerStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', 'NOT_INITIATED')`
    ).bind(collection.id, user.id, body.destinationId, payoutId, body.amount, 500,
      destination.currency, destination.country, destination.provider, destination.phoneNumber
    ).run();
    return new Response(JSON.stringify({ payoutId, status: 'pending_review' }), {
      status: 201, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleTestimonialRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  const user = (request as RequestWithUser).user!;
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/testimonials' && request.method === 'POST') {
    const body = await getBody(request);
    const result = await env.DB.prepare(
      'INSERT INTO testimonials (userId, rating, message, status) VALUES (?, ?, ?, ?)'
    ).bind(user.id, body.rating, body.message, 'pending').run();
    return new Response(JSON.stringify({ id: result.meta.last_row_id, status: 'pending' }), {
      status: 201, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleSettingsRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  const user = (request as RequestWithUser).user!;
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/settings/mine' && request.method === 'GET') {
    const settings = await env.DB.prepare(
      'SELECT * FROM organizerSettings WHERE userId = ?'
    ).bind(user.id).first();
    if (!settings) {
      return new Response(JSON.stringify({ userId: user.id, showContributorList: true, showContributionMessages: true }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(settings), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/settings' && request.method === 'PUT') {
    const body = await getBody(request);
    await env.DB.prepare(
      `INSERT INTO organizerSettings (userId, showContributorList, showContributionMessages)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE showContributorList = VALUES(showContributorList), showContributionMessages = VALUES(showContributionMessages)`
    ).bind(user.id, body.showContributorList ?? true, body.showContributionMessages ?? true).run();
    const settings = await env.DB.prepare(
      'SELECT * FROM organizerSettings WHERE userId = ?'
    ).bind(user.id).first();
    return new Response(JSON.stringify(settings), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleSubscriptionRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  const user = (request as RequestWithUser).user!;
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/subscriptions/mine' && request.method === 'GET') {
    const subs = await env.DB.prepare(
      'SELECT * FROM associationSubscriptions WHERE userId = ? ORDER BY createdAt DESC'
    ).bind(user.id).all();
    return new Response(JSON.stringify(subs.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/subscriptions/association' && request.method === 'GET') {
    const sub = await env.DB.prepare(
      `SELECT * FROM associationSubscriptions WHERE userId = ? AND status = 'active' AND endsAt > CURRENT_TIMESTAMP
       ORDER BY endsAt DESC LIMIT 1`
    ).bind(user.id).first();
    return new Response(JSON.stringify(sub || null), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/subscriptions/initiate' && request.method === 'POST') {
    const body = await getBody(request);
    const depositId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await env.DB.prepare(
      `INSERT INTO associationSubscriptions (userId, depositId, amount, phoneNumber, provider, country, currency, status, providerStatus)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 'CREATED')`
    ).bind(user.id, depositId, body.amount, body.phoneNumber, body.provider, body.country, body.currency
    ).run();
    return new Response(JSON.stringify({ depositId, status: 'pending' }), {
      status: 201, headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handleAdminRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  if (pathname === '/api/admin/overview' && request.method === 'GET') {
    const userCount = await env.DB.prepare('SELECT COUNT(*) as count FROM users').first();
    const collectionCount = await env.DB.prepare(
      "SELECT COUNT(*) as count, SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as activeCount FROM collections"
    ).first();
    const contributionCount = await env.DB.prepare(
      'SELECT COUNT(*) as count, COALESCE(SUM(amount), 0) as volume FROM contributions'
    ).first();
    const pendingTestimonials = await env.DB.prepare(
      "SELECT COUNT(*) as count FROM testimonials WHERE status = 'pending'"
    ).first();

    return new Response(JSON.stringify({
      userCount: Number(userCount?.count || 0),
      collectionCount: Number(collectionCount?.count || 0),
      activeCollectionCount: Number(collectionCount?.activeCount || 0),
      contributionCount: Number(contributionCount?.count || 0),
      collectedVolume: Number(contributionCount?.volume || 0),
      pendingTestimonialCount: Number(pendingTestimonials?.count || 0),
    }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/analytics' && request.method === 'GET') {
    const contributions = await env.DB.prepare(
      'SELECT amount, commissionPercent, createdAt FROM contributions'
    ).all();
    return new Response(JSON.stringify({
      period: '30d',
      revenueEstimate: contributions.results?.reduce((t: number, r: any) => t + Math.round(r.amount * r.commissionPercent / 100), 0) || 0,
      volume: contributions.results?.reduce((t: number, r: any) => t + r.amount, 0) || 0,
      orders: contributions.results?.length || 0,
      collectionsCreated: 0,
      averageOrder: contributions.results?.length ? Math.round((contributions.results?.reduce((t: number, r: any) => t + r.amount, 0) || 0) / contributions.results?.length) : 0,
      series: [],
    }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/collections' && request.method === 'GET') {
    const collections = await env.DB.prepare(
      `SELECT c.*, u.name as organizerName, u.email as organizerEmail
       FROM collections c
       LEFT JOIN users u ON c.organizerId = u.id
       ORDER BY c.createdAt DESC
       LIMIT 12`
    ).all();
    return new Response(JSON.stringify(collections.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/recent-contributions' && request.method === 'GET') {
    const contributions = await env.DB.prepare(
      `SELECT co.id, co.amount, co.contributorName, co.createdAt, c.title as collectionTitle, c.slug as collectionSlug
       FROM contributions co
       LEFT JOIN collections c ON co.collectionId = c.id
       ORDER BY co.createdAt DESC
       LIMIT 12`
    ).all();
    return new Response(JSON.stringify(contributions.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/pending-testimonials' && request.method === 'GET') {
    const testimonials = await env.DB.prepare(
      `SELECT t.id, t.rating, t.message, t.createdAt, u.name as userName, u.email as userEmail
       FROM testimonials t
       LEFT JOIN users u ON t.userId = u.id
       WHERE t.status = 'pending'
       ORDER BY t.createdAt DESC
       LIMIT 12`
    ).all();
    return new Response(JSON.stringify(testimonials.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/withdrawals' && request.method === 'GET') {
    const withdrawals = await env.DB.prepare(
      `SELECT w.*, c.title as collectionTitle, c.slug as collectionSlug,
              u.name as organizerName, u.email as organizerEmail,
              d.status as destinationStatus, d.phoneNumber as destinationPhoneNumber
       FROM collectionWithdrawals w
       LEFT JOIN collections c ON w.collectionId = c.id
       LEFT JOIN users u ON w.organizerId = u.id
       LEFT JOIN mobileMoneyDestinations d ON w.destinationId = d.id
       ORDER BY w.requestedAt DESC
       LIMIT 100`
    ).all();
    return new Response(JSON.stringify(withdrawals.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/mobile-money-destinations' && request.method === 'GET') {
    const destinations = await env.DB.prepare(
      `SELECT d.*, u.name as organizerName, u.email as organizerEmail
       FROM mobileMoneyDestinations d
       LEFT JOIN users u ON d.userId = u.id
       ORDER BY d.createdAt DESC
       LIMIT 100`
    ).all();
    return new Response(JSON.stringify(destinations.results || []), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/verify-mobile-money' && request.method === 'POST') {
    const body = await getBody(request);
    await env.DB.prepare(
      'UPDATE mobileMoneyDestinations SET status = ?, verifiedAt = CURRENT_TIMESTAMP WHERE id = ?'
    ).bind('verified', body.destinationId).run();
    const updated = await env.DB.prepare('SELECT * FROM mobileMoneyDestinations WHERE id = ?').bind(body.destinationId).first();
    return new Response(JSON.stringify(updated), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  if (pathname === '/api/admin/initiate-withdrawal' && request.method === 'POST') {
    const body = await getBody(request);
    await env.DB.prepare(
      'UPDATE collectionWithdrawals SET status = ?, providerStatus = ? WHERE id = ?'
    ).bind('processing', 'INITIATED', body.withdrawalId).run();
    return new Response(JSON.stringify({ success: true, status: 'processing' }), {
      headers: { ...cors, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function handlePawaPayWebhookRoutes(request: Request, env: Env, pathname: string, cors: Record<string, string>): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

  async function pawaPayFetch(url: string): Promise<any> {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${env.PAWAPAY_API_TOKEN}`, 'Content-Type': 'application/json' },
    });
    const body = (await response.json().catch(() => ({}))) as any;
    if (!response.ok) {
      const detail = body?.failureReason?.failureMessage || body?.message || `Erreur pawaPay (${response.status})`;
      throw new Error(detail);
    }
    return body;
  }

  if (pathname === '/api/pawapay/callback' && request.method === 'POST') {
    const body = await getBody(request);
    if (!body.depositId) {
      return new Response(JSON.stringify({ error: 'depositId est requis.' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    try {
      const lookup = await pawaPayFetch(`${env.PAWAPAY_BASE_URL}/v2/deposits/${body.depositId}`);
      if (lookup.status === 'FOUND' && lookup.data) {
        const contributionPayment = await env.DB.prepare(
          'SELECT collectionId, amount, commissionPercent, contributorName, message FROM pawaPayments WHERE depositId = ?'
        ).bind(body.depositId).first();
        if (contributionPayment) {
          await env.DB.prepare(
            `UPDATE pawaPayments SET providerStatus = ?, status = ?, providerTransactionId = ?, completedAt = CURRENT_TIMESTAMP WHERE depositId = ?`
          ).bind(lookup.data.status, lookup.data.status === 'COMPLETED' ? 'completed' : 'failed',
            lookup.data.providerTransactionId || null, body.depositId).run();
          if (lookup.data.status === 'COMPLETED') {
            await env.DB.prepare(
              `INSERT INTO contributions (collectionId, amount, commissionPercent, contributorName, message, paymentId)
               VALUES (?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE paymentId = VALUES(paymentId)`
            ).bind(contributionPayment.collectionId, contributionPayment.amount, contributionPayment.commissionPercent,
              contributionPayment.contributorName, contributionPayment.message, body.depositId).run();
          }
        } else {
          const sub = await env.DB.prepare(
            'SELECT userId FROM associationSubscriptions WHERE depositId = ?'
          ).bind(body.depositId).first();
          if (sub) {
            await env.DB.prepare(
              `UPDATE associationSubscriptions SET providerStatus = ?, status = ?, providerTransactionId = ? WHERE depositId = ?`
            ).bind(lookup.data.status, lookup.data.status === 'COMPLETED' ? 'active' : 'failed',
              lookup.data.providerTransactionId || null, body.depositId).run();
          }
        }
      }
      return new Response(JSON.stringify({ received: true }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    } catch (error) {
      console.error('[pawaPay] Échec du traitement de callback', error);
      return new Response(JSON.stringify({ error: 'Impossible de traiter le callback.' }), {
        status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
  }

  if (pathname === '/api/pawapay/payout-callback' && request.method === 'POST') {
    const body = await getBody(request);
    if (!body.payoutId) {
      return new Response(JSON.stringify({ error: 'payoutId est requis.' }), {
        status: 400, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
    try {
      const lookup = await pawaPayFetch(`${env.PAWAPAY_BASE_URL}/v2/payouts/${body.payoutId}`);
      if (lookup.status === 'FOUND' && lookup.data) {
        await env.DB.prepare(
          `UPDATE collectionWithdrawals SET providerStatus = ?, providerTransactionId = ?, failureCode = ?, failureMessage = ? WHERE payoutId = ?`
        ).bind(lookup.data.status, lookup.data.providerTransactionId || null,
          lookup.data.failureReason?.failureCode || null,
          lookup.data.failureReason?.failureMessage || null,
          body.payoutId).run();
      }
      return new Response(JSON.stringify({ received: true }), {
        headers: { ...cors, 'Content-Type': 'application/json' },
      });
    } catch (error) {
      console.error('[pawaPay] Échec du traitement du callback payout', error);
      return new Response(JSON.stringify({ error: 'Impossible de traiter le callback payout.' }), {
        status: 500, headers: { ...cors, 'Content-Type': 'application/json' },
      });
    }
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404, headers: { ...cors, 'Content-Type': 'application/json' },
  });
}