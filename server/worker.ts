/**
 * Cloudflare Workers - Cotisation+ Backend
 * Uses D1 database, Supabase Auth, and KV storage
 */

export interface Env {
  APP_ID: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  JWT_SECRET: string;
  DB: D1Database;
  AUTH_KV: KVNamespace;
  SESSIONS_KV: KVNamespace;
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

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    // Handle CORS preflight
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // Route handling
      const { pathname } = url;

      // Auth routes (no auth required)
      if (pathname.startsWith('/api/auth/')) {
        return handleAuthRoutes(request, env, pathname);
      }

      // Public routes
      if (pathname.startsWith('/api/public/')) {
        return handlePublicRoutes(request, env, pathname);
      }

      // Protected routes - verify auth
      const authResult = await verifyAuth(request, env);
      if (!authResult.authenticated) {
        return new Response(JSON.stringify({ error: 'Unauthorized' }), {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const authedRequest = request as RequestWithUser;
      authedRequest.user = authResult.user;

      // Protected routes
      if (pathname.startsWith('/api/collections')) {
        return handleCollectionRoutes(authedRequest, env, pathname);
      }
      if (pathname.startsWith('/api/contributions')) {
        return handleContributionRoutes(authedRequest, env, pathname);
      }
      if (pathname.startsWith('/api/withdrawals')) {
        return handleWithdrawalRoutes(authedRequest, env, pathname);
      }
      if (pathname.startsWith('/api/admin')) {
        if (authResult.user.role !== 'admin') {
          return new Response(JSON.stringify({ error: 'Forbidden' }), {
            status: 403,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }
        return handleAdminRoutes(authedRequest, env, pathname);
      }

      return new Response(JSON.stringify({ error: 'Not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });

    } catch (error) {
      console.error('[Worker Error]', error);
      return new Response(JSON.stringify({ error: 'Internal server error', details: String(error) }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  },
};

// ============================================
// Auth Middleware - Uses Supabase Auth
// ============================================
async function verifyAuth(request: Request, env: Env): Promise<{ authenticated: boolean; user?: any }> {
  // Check for session token in cookies or Authorization header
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

  if (!token) {
    return { authenticated: false };
  }

  try {
    // Verify token with Supabase Auth API
    const userResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
      headers: {
        'Authorization': `Bearer ${token}`,
        'apikey': env.SUPABASE_ANON_KEY,
      },
    });

    if (!userResponse.ok) {
      return { authenticated: false };
    }

    const supabaseUser = await userResponse.json() as any;

    // Get or create user in our database
    let user = await env.DB.prepare(
      'SELECT id, openId, name, email, role, createdAt, updatedAt, lastSignedIn FROM users WHERE openId = ?'
    ).bind(supabaseUser.id).first();

    if (!user) {
      // Auto-create user on first login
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
        now,
        now,
        now
      ).run();

      user = await env.DB.prepare(
        'SELECT id, openId, name, email, role, createdAt, updatedAt, lastSignedIn FROM users WHERE openId = ?'
      ).bind(supabaseUser.id).first();
    } else {
      // Update lastSignedIn
      await env.DB.prepare(
        'UPDATE users SET lastSignedIn = ? WHERE id = ?'
      ).bind(new Date().toISOString(), user.id).run();
    }

    return { authenticated: true, user };
  } catch (error) {
    console.error('[Auth Error]', error);
    return { authenticated: false };
  }
}

// ============================================
// Auth Routes
// ============================================
async function handleAuthRoutes(request: Request, env: Env, pathname: string): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Auth callback (Supabase OAuth redirect)
  if (pathname === '/api/auth/callback' && request.method === 'GET') {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const error = url.searchParams.get('error');

    if (error) {
      return Response.redirect(new URL('/?error=auth_denied', request.url).toString(), 302);
    }

    if (!code) {
      return Response.redirect(new URL('/?error=no_code', request.url).toString(), 302);
    }

    try {
      // Exchange code for session with Supabase
      const tokenResponse = await fetch(`${env.SUPABASE_URL}/auth/v1/token?grant_type=authorization_code`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': env.SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          auth_code: code,
          redirect_to: url.origin,
        }),
      });

      if (!tokenResponse.ok) {
        console.error('[Auth Callback] Token exchange failed:', await tokenResponse.text());
        return Response.redirect(new URL('/?error=token_failed', request.url).toString(), 302);
      }

      const tokens = await tokenResponse.json() as any;
      const accessToken = tokens.access_token;

      // Set session cookie
      const cookieOptions = 'app_session_id=' + accessToken + '; Path=/; HttpOnly; SameSite=None; Secure; Max-Age=31536000';

      return Response.redirect(new URL('/', request.url).toString(), 302, {
        headers: { 'Set-Cookie': cookieOptions },
      });
    } catch (error) {
      console.error('[Auth Callback] Error:', error);
      return Response.redirect(new URL('/?error=callback_failed', request.url).toString(), 302);
    }
  }

  // Login endpoint - redirect to Supabase Auth
  if (pathname === '/api/auth/login' && request.method === 'GET') {
    const supabaseAuthUrl = `${env.SUPABASE_URL}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(new URL(request.url).origin + '/api/auth/callback')}`;
    return Response.redirect(supabaseAuthUrl, 302);
  }

  // Logout endpoint
  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    // Clear session cookie
    return new Response(JSON.stringify({ success: true }), {
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/json',
        'Set-Cookie': 'app_session_id=; Path=/; HttpOnly; Max-Age=0',
      },
    });
  }

  // Get current user
  if (pathname === '/api/auth/me' && request.method === 'GET') {
    const authResult = await verifyAuth(request, env);
    if (!authResult.authenticated) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(authResult.user), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================
// Public Routes
// ============================================
async function handlePublicRoutes(request: Request, env: Env, pathname: string): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Get published collections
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

    return new Response(JSON.stringify(collections.results || []), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Get single collection by slug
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
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify(collection), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Get published testimonials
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
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================
// Collection Routes (Protected)
// ============================================
async function handleCollectionRoutes(request: Request, env: Env, pathname: string): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  const user = (request as RequestWithUser).user!;

  // Get my collections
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

    return new Response(JSON.stringify(collections.results || []), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Create collection
  if (pathname === '/api/collections' && request.method === 'POST') {
    const body = await request.json() as any;
    const slug = body.slug || `collection-${Date.now()}`;

    const result = await env.DB.prepare(
      `INSERT INTO collections (organizerId, slug, title, description, eventType, customEventType, goalAmount, commissionPercent, deadline, photoUrl, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      user.id,
      slug,
      body.title,
      body.description,
      body.eventType,
      body.customEventType || null,
      body.goalAmount,
      body.commissionPercent || 3,
      body.deadline || null,
      body.photoUrl || null,
      'active'
    ).run();

    const newCollection = await env.DB.prepare(
      'SELECT * FROM collections WHERE id = ?'
    ).bind(result.meta.last_row_id).first();

    return new Response(JSON.stringify(newCollection), {
      status: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Get single collection
  if (pathname.match(/^\/api\/collections\/\d+$/) && request.method === 'GET') {
    const id = pathname.split('/').pop()!;
    const collection = await env.DB.prepare(
      'SELECT * FROM collections WHERE id = ? AND organizerId = ?'
    ).bind(id, user.id).first();

    if (!collection) {
      return new Response(JSON.stringify({ error: 'Collection not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify(collection), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Update collection
  if (pathname.match(/^\/api\/collections\/\d+$/) && request.method === 'PUT') {
    const id = pathname.split('/').pop()!;
    const body = await request.json() as any;

    await env.DB.prepare(
      `UPDATE collections SET title = ?, description = ?, goalAmount = ?, deadline = ?, status = ?, updatedAt = CURRENT_TIMESTAMP
       WHERE id = ? AND organizerId = ?`
    ).bind(
      body.title,
      body.description,
      body.goalAmount,
      body.deadline || null,
      body.status || 'active',
      id,
      user.id
    ).run();

    const updated = await env.DB.prepare('SELECT * FROM collections WHERE id = ?').bind(id).first();
    return new Response(JSON.stringify(updated), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Delete collection
  if (pathname.match(/^\/api\/collections\/\d+$/) && request.method === 'DELETE') {
    const id = pathname.split('/').pop()!;

    // Check for financial activity
    const payments = await env.DB.prepare(
      'SELECT COUNT(*) as count FROM pawaPayments WHERE collectionId = ?'
    ).bind(id).first();

    if (payments && Number(payments.count) > 0) {
      return new Response(JSON.stringify({ error: 'Cannot delete collection with financial activity' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await env.DB.prepare('DELETE FROM collections WHERE id = ? AND organizerId = ?').bind(id, user.id).run();
    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================
// Contribution Routes (Protected)
// ============================================
async function handleContributionRoutes(request: Request, env: Env, pathname: string): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Get contributions for a collection
  if (pathname.match(/^\/api\/contributions\/\d+$/) && request.method === 'GET') {
    const collectionId = pathname.split('/').pop()!;
    const contributions = await env.DB.prepare(
      `SELECT c.*, p.status as paymentStatus, p.providerTransactionId
       FROM contributions c
       LEFT JOIN pawaPayments p ON c.paymentId = p.depositId
       WHERE c.collectionId = ?
       ORDER BY c.createdAt DESC`
    ).bind(collectionId).all();

    return new Response(JSON.stringify(contributions.results || []), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================
// Withdrawal Routes (Protected)
// ============================================
async function handleWithdrawalRoutes(request: Request, env: Env, pathname: string): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  return new Response(JSON.stringify({ error: 'Not implemented' }), {
    status: 501,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// ============================================
// Admin Routes (Protected - Admin only)
// ============================================
async function handleAdminRoutes(request: Request, env: Env, pathname: string): Promise<Response> {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };

  if (request.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  // Admin overview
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
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ error: 'Not found' }), {
    status: 404,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}