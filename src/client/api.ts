import type { ProductCategory, ProductItem } from '../shared/catalog';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin' | 'guest';
}

export interface AuthSessionState {
  token: string;
  user: AuthUser;
  expiresAt: number;
}

export interface MerchantOrderNotificationMeta {
  targetEmail: string;
  targetPhone: string;
  emailStatus: string;
  whatsappStatus: string;
  whatsappUrl: string;
  mailtoUrl: string;
}

export interface OrderRecord {
  id: string;
  orderCode: string;
  items: Array<{
    productId: string;
    name: string;
    sku: string;
    quantity: number;
    unitPriceCents: number;
    selectedColor?: string;
  }>;
  totalCents: number;
  shipping: {
    customerName: string;
    customerEmail: string;
    phone: string;
    shippingAddress: string;
    notes: string;
  };
  encryptedAtRest: boolean;
  status: 'confirmed' | 'preparing' | 'cancelled';
  createdAt: string;
  merchantNotification?: MerchantOrderNotificationMeta | null;
}

export interface HealthReport {
  status: string;
  service: string;
  security: {
    rateLimiting: boolean;
    ipLimiting: boolean;
    encryption: string;
    passwordHashing: string;
    rls: string;
    sessionTtlSeconds: number;
    cors: string;
  };
  limiterStats: {
    activeBuckets: number;
    blockedIpCount: number;
    windowMs: number;
    maxRequests: number;
    maxAuthFailures: number;
  };
}

export interface DailyAnalyticsRow {
  date: string;
  uniqueVisitors: number;
  pageViews: number;
  registrations: number;
  orders: number;
  revenueCents: number;
}

export interface NotificationDispatchItem {
  id: string;
  eventType: 'order' | 'register' | 'visit' | 'daily_report';
  title: string;
  summary: string;
  targetEmail: string;
  targetPhone: string;
  emailStatus: 'sent' | 'pending_config' | 'failed';
  whatsappStatus: 'sent' | 'pending_config' | 'failed';
  emailProvider: string;
  whatsappProvider: string;
  whatsappUrl: string;
  mailtoUrl: string;
  createdAt: string;
  errorDetail?: string;
}

export interface AdminAnalyticsData {
  today: DailyAnalyticsRow;
  recentDays: DailyAnalyticsRow[];
  totals: {
    uniqueVisitors: number;
    pageViews: number;
    registrations: number;
    orders: number;
    revenueCents: number;
  };
  channels: {
    targetEmail: string;
    targetPhone: string;
    emailConfigured: boolean;
    emailProvider: string;
    whatsappConfigured: boolean;
    whatsappProvider: string;
  };
  recentVisits: Array<{
    id: string;
    date: string;
    timestamp: string;
    pagePath: string;
    referrer: string;
    deviceType: string;
    isUniqueToday: boolean;
  }>;
  recentRegistrations: Array<{
    id: string;
    name: string;
    email: string;
    createdAt: string;
  }>;
  orders: OrderRecord[];
  notifications: NotificationDispatchItem[];
}

export interface AdminAuthStatus {
  configured: boolean;
  source: 'env' | 'claimed' | 'unclaimed';
  adminEmail: string;
}

// Held strictly in JS memory (never localStorage/sessionStorage)
let authTokenMemory: string | null = null;
let guestTokenMemory: string | null = null;
let adminTokenMemory: string | null = null;

export function setMemoryAuthToken(token: string | null) {
  authTokenMemory = token;
}

export function setMemoryGuestToken(token: string | null) {
  guestTokenMemory = token;
}

export function getMemoryAuthToken(): string | null {
  return authTokenMemory;
}

export function setMemoryAdminToken(token: string | null) {
  adminTokenMemory = token;
}

export function getMemoryAdminToken(): string | null {
  return adminTokenMemory;
}

async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
  options: { useAdminToken?: boolean } = {},
): Promise<T> {
  const headers = new Headers(init.headers || {});
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  headers.set('X-Requested-With', 'RafaStoreClient');
  if (options.useAdminToken) {
    if (adminTokenMemory) {
      headers.set('Authorization', `Bearer ${adminTokenMemory}`);
    }
  } else if (authTokenMemory) {
    headers.set('Authorization', `Bearer ${authTokenMemory}`);
  } else if (guestTokenMemory) {
    headers.set('X-Guest-Session', guestTokenMemory);
  }

  const res = await fetch(path, { ...init, headers });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(json.error || `Error ${res.status}`);
  }
  return json as T;
}

export async function fetchProducts(category?: ProductCategory | 'all', q?: string): Promise<ProductItem[]> {
  const params = new URLSearchParams();
  if (category && category !== 'all') params.set('category', category);
  if (q) params.set('q', q);
  const qs = params.toString();
  const data = await apiFetch<{ products: ProductItem[] }>(`/api/products${qs ? `?${qs}` : ''}`);
  return data.products;
}

export async function trackPageVisit(payload: {
  visitorId: string;
  pagePath: string;
  referrer: string;
  deviceType: string;
}): Promise<{ ok: boolean; date: string; isNewUniqueToday: boolean }> {
  return apiFetch<{ ok: boolean; date: string; isNewUniqueToday: boolean }>('/api/analytics/visit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function ensureGuestSession(): Promise<{ token: string; expiresAt: number }> {
  if (guestTokenMemory) {
    return { token: guestTokenMemory, expiresAt: Date.now() + 3000_000 };
  }
  const data = await apiFetch<{ token: string; expiresAt: number }>('/api/guest-session', {
    method: 'POST',
  });
  guestTokenMemory = data.token;
  return data;
}

export async function registerUser(payload: {
  name: string;
  email: string;
  password: string;
}): Promise<AuthSessionState> {
  const data = await apiFetch<{ token: string; user: AuthUser; expiresAt: number }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  authTokenMemory = data.token;
  return { token: data.token, user: data.user, expiresAt: data.expiresAt };
}

export async function loginUser(payload: { email: string; password: string }): Promise<AuthSessionState> {
  const data = await apiFetch<{ token: string; user: AuthUser; expiresAt: number }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  authTokenMemory = data.token;
  return { token: data.token, user: data.user, expiresAt: data.expiresAt };
}

export async function refreshSession(): Promise<AuthSessionState> {
  const data = await apiFetch<{ token: string; user: AuthUser; expiresAt: number }>('/api/auth/refresh', {
    method: 'POST',
  });
  authTokenMemory = data.token;
  return { token: data.token, user: data.user, expiresAt: data.expiresAt };
}

export async function logoutUser(): Promise<void> {
  try {
    await apiFetch('/api/auth/logout', { method: 'POST' });
  } finally {
    authTokenMemory = null;
  }
}

export async function fetchOrders(): Promise<OrderRecord[]> {
  if (!authTokenMemory && !guestTokenMemory) return [];
  const data = await apiFetch<{ orders: OrderRecord[] }>('/api/orders');
  return data.orders;
}

export async function createOrder(payload: {
  customerName: string;
  customerEmail: string;
  phone: string;
  shippingAddress: string;
  notes: string;
  items: Array<{ productId: string; quantity: number; selectedColor?: string }>;
}): Promise<OrderRecord> {
  if (!authTokenMemory && !guestTokenMemory) {
    await ensureGuestSession();
  }
  const data = await apiFetch<{
    order: OrderRecord;
    merchantNotification?: MerchantOrderNotificationMeta | null;
  }>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return {
    ...data.order,
    merchantNotification: data.merchantNotification ?? null,
  };
}

export async function cancelOrder(orderId: string): Promise<OrderRecord> {
  const data = await apiFetch<{ order: OrderRecord }>(`/api/orders/${encodeURIComponent(orderId)}`, {
    method: 'DELETE',
  });
  return data.order;
}

export async function fetchWishlist(): Promise<string[]> {
  if (!authTokenMemory && !guestTokenMemory) return [];
  const data = await apiFetch<{ productIds: string[] }>('/api/wishlist');
  return data.productIds;
}

export async function toggleWishlistApi(productId: string): Promise<{ saved: boolean; productIds: string[] }> {
  if (!authTokenMemory && !guestTokenMemory) {
    await ensureGuestSession();
  }
  return apiFetch<{ saved: boolean; productIds: string[] }>('/api/wishlist/toggle', {
    method: 'POST',
    body: JSON.stringify({ productId }),
  });
}

export async function fetchHealth(): Promise<HealthReport> {
  return apiFetch<HealthReport>('/api/health');
}

export async function fetchAdminStatus(): Promise<AdminAuthStatus> {
  return apiFetch<AdminAuthStatus>('/api/admin/status');
}

export async function setupAdminPassword(password: string): Promise<{ token: string; adminEmail: string }> {
  const data = await apiFetch<{ token: string; adminEmail: string }>('/api/admin/setup', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  adminTokenMemory = data.token;
  return data;
}

export async function loginAdmin(password: string): Promise<{ token: string; adminEmail: string }> {
  const data = await apiFetch<{ token: string; adminEmail: string }>('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
  adminTokenMemory = data.token;
  return data;
}

export async function fetchAdminAnalytics(): Promise<AdminAnalyticsData> {
  return apiFetch<AdminAnalyticsData>('/api/admin/analytics', {}, { useAdminToken: true });
}

export async function sendDailyReportNow(): Promise<{
  dispatch: NotificationDispatchItem;
  snapshot: AdminAnalyticsData;
}> {
  return apiFetch<{ dispatch: NotificationDispatchItem; snapshot: AdminAnalyticsData }>(
    '/api/admin/send-daily-report',
    { method: 'POST' },
    { useAdminToken: true },
  );
}
