const RAW_BASE = (import.meta.env.VITE_WORKER_URL || '').replace(/\/$/, '');

// ---------------------------------------------------------------------------
// Token handling – when the OAuth callback redirects with `auth_token` in the URL,
// we store it in `sessionStorage` so the subsequent API calls can include it.
// The query parameter is then removed from the address bar to avoid leakage.
// ---------------------------------------------------------------------------
if (typeof window !== 'undefined') {
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get('auth_token');
  if (token) {
    // Store in the same format expected by `getToken()`
    sessionStorage.setItem('manus-cookie', `app_session_id=${token}`);
    // Clean the URL (remove auth_token query param) without reloading
    urlParams.delete('auth_token');
    const newSearch = urlParams.toString();
    const newUrl = `${window.location.origin}${window.location.pathname}${newSearch ? '?' + newSearch : ''}${window.location.hash}`;
    window.history.replaceState(null, '', newUrl);
  }
}

const API_BASE = RAW_BASE ? `${RAW_BASE}/api` : '/api';

async function request(path: string, options: RequestInit = {}): Promise<any> {
  const url = `${API_BASE}${path}`;
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers as Record<string, string>,
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(url, { ...options, headers, credentials: 'include' });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({ error: res.statusText }))) as any;
    throw new Error(err.error || err.message || `HTTP ${res.status}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

function getToken(): string | null {
  try {
    const raw = sessionStorage.getItem('manus-cookie');
    const prefix = 'app_session_id=';
    const pair = raw?.split(';').find((item) => item.trim().startsWith(prefix));
    return pair?.trim().slice(prefix.length) || null;
  } catch { return null; }
}

export interface PaymentOption {
  country: string;
  countryName: string;
  currency: string;
  provider: string;
  providerName: string;
  minAmount: number;
  maxAmount: number;
  dialCode: string;
}

export interface Collection {
  id: number;
  slug: string;
  title: string;
  description: string;
  eventType: string;
  customEventType?: string;
  photoUrl?: string;
  goalAmount: number;
  totalCollected: number;
  contributorCount: number;
  deadline?: string;
  status: string;
  isOpen: boolean;
  organizerName?: string;
  organizerEmail?: string;
  latestContributions: Array<{
    id: number;
    contributorName: string;
    amount: number;
    message?: string;
    createdAt: string;
  }>;
  contributions?: Array<{
    id: number;
    contributorName: string;
    amount: number;
    message?: string;
    createdAt: string;
  }>;
}

export interface Contribution {
  id: number;
  collectionId: number;
  collectionTitle: string;
  collectionSlug: string;
  contributorName: string;
  amount: number;
  currency: string;
  message?: string;
  status: string;
  createdAt: string;
}

export interface AdminOverview {
  userCount: number;
  collectionCount: number;
  activeCollectionCount: number;
  contributionCount: number;
  collectedVolume: number;
  pendingTestimonialCount: number;
}

export interface AdminAnalytics {
  period: string;
  revenueEstimate: number;
  volume: number;
  orders: number;
  collectionsCreated: number;
  averageOrder: number;
  changes: { revenueEstimate: number | null; volume: number | null; orders: number | null };
  series: { label: string; volume: number; orders: number }[];
  currentMonth: { volume: number; orders: number };
  yearToDate: { volume: number; orders: number };
}

export interface AdminCollection {
  id: number;
  title: string;
  eventType: string;
  customEventType?: string;
  organizerName?: string;
  organizerEmail?: string;
  goalAmount: number;
  totalCollected: number;
  status: string;
  createdAt: string;
}

export interface AdminContribution {
  id: number;
  contributorName: string;
  collectionTitle: string;
  collectionSlug: string;
  amount: number;
  createdAt: string;
}

export interface AdminWithdrawal {
  id: number;
  collectionTitle: string;
  organizerName?: string;
  organizerEmail?: string;
  provider: string;
  destinationPhoneNumber: string;
  country: string;
  amount: number;
  currency: string;
  status: string;
  destinationStatus?: string;
  failureMessage?: string;
}

export interface AdminMobileMoneyDestination {
  id: number;
  organizerName?: string;
  organizerEmail?: string;
  provider: string;
  country: string;
  phoneNumber: string;
  currency: string;
  status: string;
  createdAt: string;
}

export interface WithdrawalOverview {
  availableBalance: number;
  grossConfirmedAmount?: number;
  platformCommissionAmount?: number;
  payoutFeeAmount: number;
  reservedWithdrawalAmount?: number;
  safetyHoldAmount?: number;
  safetyHoldCount?: number;
  nextAvailableAt?: string;
  destinations: Array<{
    id: number;
    provider: string;
    phoneNumber: string;
    country: string;
    currency: string;
    status: string;
  }>;
  withdrawals: Array<{
    id: number;
    amount: number;
    currency: string;
    status: string;
  }>;
}


export interface Testimonial {
  id: number;
  rating: number;
  message: string;
  createdAt: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  avatarUrl?: string;
}

export { API_BASE };

export const api = {
  get: (path: string) => request(path),
  post: (path: string, body: unknown) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path: string, body: unknown) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (path: string) => request(path, { method: 'DELETE' }),

  // Auth
  login: () => { window.location.href = `${API_BASE}/auth/login`; },
  logout: () => request(`${API_BASE}/auth/logout`, { method: 'POST' }),
  me: () => request(`${API_BASE}/auth/me`),

  // Collections (public)
  publicCollections: (): Promise<Collection[]> => request(`${API_BASE}/public/collections`),
  publicCollectionBySlug: (slug: string): Promise<Collection> => request(`${API_BASE}/public/collections/${slug}`),

  // Collections (protected, by slug for organizer)
  getCollectionBySlug: (slug: string): Promise<Collection> => request(`${API_BASE}/collections/by-slug/${encodeURIComponent(slug)}`),

  // Collections (protected)
  myCollections: (): Promise<Collection[]> => request(`${API_BASE}/collections`),
  createCollection: (data: unknown) => api.post(`${API_BASE}/collections`, data),
  getCollection: (id: number) => request(`${API_BASE}/collections/${id}`),
  updateCollection: (slugOrId: string | number, data: unknown) => api.put(`${API_BASE}/collections/${slugOrId}`, data),
  deleteCollection: (slugOrId: string | number) => api.delete(`${API_BASE}/collections/${slugOrId}`),
  setCollectionStatus: (slugOrId: string | number, status: string) => api.post(`${API_BASE}/collections/${slugOrId}/status`, { status }),

  // Contributions
  getContributions: (collectionId: number): Promise<Contribution[]> => request(`${API_BASE}/contributions/${collectionId}`),
  initiateContribution: (data: unknown) => api.post(`${API_BASE}/contributions/initiate`, data),
  confirmPayment: (data: unknown) => api.post(`${API_BASE}/contributions/payment`, data),
  getQuote: (data: unknown) => api.post(`${API_BASE}/contributions/quote`, data),

  // Payments
  getPaymentOptions: (): Promise<PaymentOption[]> => request(`${API_BASE}/payments/options`),

  // Testimonials
  createTestimonial: (data: unknown) => api.post(`${API_BASE}/testimonials`, data),
  getPublishedTestimonials: () => request(`${API_BASE}/public/testimonials`),

  // Settings
  getSettings: () => request(`${API_BASE}/settings/mine`),
  updateSettings: (data: unknown) => api.put(`${API_BASE}/settings`, data),

  // Subscriptions
  getMySubscriptions: () => request(`${API_BASE}/subscriptions/mine`),
  getActiveAssociation: () => request(`${API_BASE}/subscriptions/association`),
  initiateSubscription: (data: unknown) => api.post(`${API_BASE}/subscriptions/initiate`, data),

  // Withdrawals
  getWithdrawals: (slug?: string): Promise<WithdrawalOverview> => request(`${API_BASE}/withdrawals/overview${slug ? `?slug=${encodeURIComponent(slug)}` : ""}`),
  requestWithdrawal: (data: unknown) => api.post(`${API_BASE}/withdrawals/request`, data),
  registerMobileMoneyDestination: (data: unknown) => api.post(`${API_BASE}/withdrawals/register-destination`, data),

  // Admin
  adminOverview: (): Promise<AdminOverview> => request(`${API_BASE}/admin/overview`),
  adminAnalytics: (params: { period: string }): Promise<AdminAnalytics> => request(`${API_BASE}/admin/analytics?period=${params.period}`),
  adminCollections: (): Promise<AdminCollection[]> => request(`${API_BASE}/admin/collections`),
  adminRecentContributions: (): Promise<AdminContribution[]> => request(`${API_BASE}/admin/recent-contributions`),
  adminPendingTestimonials: () => request(`${API_BASE}/admin/pending-testimonials`),
  adminWithdrawals: (): Promise<AdminWithdrawal[]> => request(`${API_BASE}/admin/withdrawals`),
  adminMobileMoneyDestinations: (): Promise<AdminMobileMoneyDestination[]> => request(`${API_BASE}/admin/mobile-money-destinations`),
  adminVerifyMobileMoney: (data: unknown) => api.post(`${API_BASE}/admin/verify-mobile-money`, data),
  adminInitiateWithdrawal: (data: unknown) => api.post(`${API_BASE}/admin/initiate-withdrawal`, data),
};