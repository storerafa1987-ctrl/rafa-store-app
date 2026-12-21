import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { decryptField, encryptField, hashPassword, verifyPassword } from './crypto.ts';
import {
  formatBoliviaDateKey,
  getChannelConfigurationStatus,
  getMerchantEmail,
  type ChannelConfigurationStatus,
  type DailyAnalyticsSummary,
  type NotificationDispatchRecord,
} from './notifications.ts';
import { assertRowAccess, filterRowsByRLS, type RLSContext, type RLSOwnedRow } from './rls.ts';

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: 'customer' | 'admin';
  createdAt: string;
}

export interface OrderLineItem {
  productId: string;
  name: string;
  sku: string;
  quantity: number;
  unitPriceCents: number;
  selectedColor?: string;
}

export interface StoredOrder extends RLSOwnedRow {
  id: string;
  orderCode: string;
  ownerId: string;
  ownerType: 'customer' | 'guest';
  items: OrderLineItem[];
  totalCents: number;
  /** AES-256-GCM encrypted JSON blob containing customerName, customerEmail, phone, shippingAddress, notes */
  encryptedShippingPayload: string;
  status: 'confirmed' | 'preparing' | 'cancelled';
  createdAt: string;
}

export interface PublicOrderView {
  id: string;
  orderCode: string;
  items: OrderLineItem[];
  totalCents: number;
  shipping: {
    customerName: string;
    customerEmail: string;
    phone: string;
    shippingAddress: string;
    notes: string;
  };
  encryptedAtRest: true;
  status: 'confirmed' | 'preparing' | 'cancelled';
  createdAt: string;
}

export interface WishlistRow extends RLSOwnedRow {
  id: string;
  ownerId: string;
  productId: string;
  createdAt: string;
}

export interface VisitEventRecord {
  id: string;
  date: string;
  timestamp: string;
  pagePath: string;
  referrer: string;
  deviceType: string;
  isUniqueToday: boolean;
}

export interface RegistrationSummary {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AdminAnalyticsSnapshot {
  today: DailyAnalyticsSummary;
  recentDays: DailyAnalyticsSummary[];
  totals: {
    uniqueVisitors: number;
    pageViews: number;
    registrations: number;
    orders: number;
    revenueCents: number;
  };
  channels: ChannelConfigurationStatus;
  recentVisits: VisitEventRecord[];
  recentRegistrations: RegistrationSummary[];
  orders: PublicOrderView[];
  notifications: NotificationDispatchRecord[];
}

interface DailyBucket {
  date: string;
  uniqueVisitorHashes: Set<string>;
  pageViews: number;
  registrations: number;
  orders: number;
  revenueCents: number;
}

interface PersistedNonPiiState {
  adminPasswordHash: string | null;
  days: Array<{
    date: string;
    uniqueVisitorHashes: string[];
    pageViews: number;
    registrations: number;
    orders: number;
    revenueCents: number;
  }>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const ANALYTICS_STATE_FILE = path.resolve(DATA_DIR, 'store-analytics.json');

function ensureSafeStatePath(targetPath: string): boolean {
  const normalized = path.resolve(targetPath);
  return normalized.startsWith(DATA_DIR + path.sep);
}

class EncryptedStore {
  private usersByEmail = new Map<string, StoredUser>();
  private usersById = new Map<string, StoredUser>();
  private orders = new Map<string, StoredOrder>();
  private wishlists = new Map<string, WishlistRow>();
  private dailyBuckets = new Map<string, DailyBucket>();
  private recentVisits: VisitEventRecord[] = [];
  private recentRegistrations: RegistrationSummary[] = [];
  private notifications: NotificationDispatchRecord[] = [];
  private adminPasswordHash: string | null = null;

  constructor() {
    this.loadNonPiiState();
  }

  private loadNonPiiState(): void {
    try {
      if (!ensureSafeStatePath(ANALYTICS_STATE_FILE) || !fs.existsSync(ANALYTICS_STATE_FILE)) {
        return;
      }
      const raw = fs.readFileSync(ANALYTICS_STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedNonPiiState;
      if (typeof parsed.adminPasswordHash === 'string' && parsed.adminPasswordHash.includes(':')) {
        this.adminPasswordHash = parsed.adminPasswordHash;
      }
      if (Array.isArray(parsed.days)) {
        for (const day of parsed.days) {
          if (!day || typeof day.date !== 'string') continue;
          this.dailyBuckets.set(day.date, {
            date: day.date,
            uniqueVisitorHashes: new Set(Array.isArray(day.uniqueVisitorHashes) ? day.uniqueVisitorHashes : []),
            pageViews: Number(day.pageViews) || 0,
            registrations: Number(day.registrations) || 0,
            orders: Number(day.orders) || 0,
            revenueCents: Number(day.revenueCents) || 0,
          });
        }
      }
    } catch {
      // Safe fallback to fresh state if file is unreadable
    }
  }

  private saveNonPiiState(): void {
    try {
      if (!ensureSafeStatePath(ANALYTICS_STATE_FILE)) return;
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const payload: PersistedNonPiiState = {
        adminPasswordHash: this.adminPasswordHash,
        days: Array.from(this.dailyBuckets.values())
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, 90)
          .map((d) => ({
            date: d.date,
            uniqueVisitorHashes: Array.from(d.uniqueVisitorHashes).slice(-2000),
            pageViews: d.pageViews,
            registrations: d.registrations,
            orders: d.orders,
            revenueCents: d.revenueCents,
          })),
      };
      fs.writeFileSync(ANALYTICS_STATE_FILE, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // Ignore write failures in read-only environments
    }
  }

  private getOrCreateBucket(dateKey: string): DailyBucket {
    let bucket = this.dailyBuckets.get(dateKey);
    if (!bucket) {
      bucket = {
        date: dateKey,
        uniqueVisitorHashes: new Set<string>(),
        pageViews: 0,
        registrations: 0,
        orders: 0,
        revenueCents: 0,
      };
      this.dailyBuckets.set(dateKey, bucket);
    }
    return bucket;
  }

  private toDailySummary(bucket: DailyBucket): DailyAnalyticsSummary {
    return {
      date: bucket.date,
      uniqueVisitors: bucket.uniqueVisitorHashes.size,
      pageViews: bucket.pageViews,
      registrations: bucket.registrations,
      orders: bucket.orders,
      revenueCents: bucket.revenueCents,
    };
  }

  getAdminAuthStatus(): { configured: boolean; source: 'env' | 'claimed' | 'unclaimed'; adminEmail: string } {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      return { configured: true, source: 'env', adminEmail: getMerchantEmail() };
    }
    if (this.adminPasswordHash) {
      return { configured: true, source: 'claimed', adminEmail: getMerchantEmail() };
    }
    return { configured: false, source: 'unclaimed', adminEmail: getMerchantEmail() };
  }

  claimAdminPassword(password: string): void {
    const status = this.getAdminAuthStatus();
    if (status.configured) {
      const err = new Error('El acceso del propietario ya fue configurado.');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    this.adminPasswordHash = hashPassword(password);
    this.saveNonPiiState();
  }

  verifyAdminPassword(password: string): boolean {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    if (envPasscode) {
      const providedDigest = crypto.createHash('sha256').update(password).digest();
      const expectedDigest = crypto.createHash('sha256').update(envPasscode).digest();
      return crypto.timingSafeEqual(providedDigest, expectedDigest);
    }
    if (!this.adminPasswordHash) return false;
    return verifyPassword(password, this.adminPasswordHash);
  }

  recordVisit(input: {
    visitorKey: string;
    pagePath: string;
    referrer: string;
    deviceType: string;
    now?: Date;
  }): { visit: VisitEventRecord; today: DailyAnalyticsSummary; isNewUniqueToday: boolean } {
    const now = input.now ?? new Date();
    const dateKey = formatBoliviaDateKey(now);
    const bucket = this.getOrCreateBucket(dateKey);

    const visitorHash = crypto
      .createHash('sha256')
      .update(`${dateKey}:${input.visitorKey}`)
      .digest('hex')
      .slice(0, 24);

    const isNewUniqueToday = !bucket.uniqueVisitorHashes.has(visitorHash);
    bucket.uniqueVisitorHashes.add(visitorHash);
    bucket.pageViews += 1;

    const visit: VisitEventRecord = {
      id: `vis_${crypto.randomUUID()}`,
      date: dateKey,
      timestamp: now.toISOString(),
      pagePath: input.pagePath,
      referrer: input.referrer,
      deviceType: input.deviceType,
      isUniqueToday: isNewUniqueToday,
    };

    this.recentVisits.unshift(visit);
    if (this.recentVisits.length > 100) {
      this.recentVisits.length = 100;
    }
    this.saveNonPiiState();

    return {
      visit,
      today: this.toDailySummary(bucket),
      isNewUniqueToday,
    };
  }

  getTodayAnalytics(now = new Date()): DailyAnalyticsSummary {
    const dateKey = formatBoliviaDateKey(now);
    const bucket = this.getOrCreateBucket(dateKey);
    return this.toDailySummary(bucket);
  }

  getRecentDailyAnalytics(limit = 14): DailyAnalyticsSummary[] {
    const todayKey = formatBoliviaDateKey();
    this.getOrCreateBucket(todayKey);
    return Array.from(this.dailyBuckets.values())
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, limit)
      .map((b) => this.toDailySummary(b));
  }

  addNotificationLog(record: NotificationDispatchRecord): void {
    this.notifications.unshift(record);
    if (this.notifications.length > 100) {
      this.notifications.length = 100;
    }
  }

  registerUser(name: string, email: string, password: string): StoredUser {
    if (this.usersByEmail.has(email)) {
      const err = new Error('Ya existe una cuenta registrada con este correo.');
      (err as Error & { statusCode?: number }).statusCode = 409;
      throw err;
    }
    const now = new Date();
    const user: StoredUser = {
      id: `usr_${crypto.randomUUID()}`,
      name,
      email,
      passwordHash: hashPassword(password),
      role: 'customer',
      createdAt: now.toISOString(),
    };
    this.usersByEmail.set(email, user);
    this.usersById.set(user.id, user);

    const bucket = this.getOrCreateBucket(formatBoliviaDateKey(now));
    bucket.registrations += 1;
    this.recentRegistrations.unshift({
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    });
    if (this.recentRegistrations.length > 100) {
      this.recentRegistrations.length = 100;
    }
    this.saveNonPiiState();
    return user;
  }

  authenticateUser(email: string, password: string): StoredUser | null {
    const user = this.usersByEmail.get(email);
    if (!user) return null;
    if (!verifyPassword(password, user.passwordHash)) return null;
    return user;
  }

  getUserById(id: string): StoredUser | null {
    return this.usersById.get(id) ?? null;
  }

  createOrder(
    ctx: RLSContext,
    payload: {
      items: OrderLineItem[];
      totalCents: number;
      shipping: {
        customerName: string;
        customerEmail: string;
        phone: string;
        shippingAddress: string;
        notes: string;
      };
    },
  ): PublicOrderView {
    const now = new Date();
    const orderId = `ord_${crypto.randomUUID()}`;
    const orderCode = `RS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const encryptedShippingPayload = encryptField(JSON.stringify(payload.shipping));

    const record: StoredOrder = {
      id: orderId,
      orderCode,
      ownerId: ctx.principalId,
      ownerType: ctx.role === 'guest' ? 'guest' : 'customer',
      items: payload.items,
      totalCents: payload.totalCents,
      encryptedShippingPayload,
      status: 'confirmed',
      createdAt: now.toISOString(),
    };

    assertRowAccess(ctx, record, 'insert');
    this.orders.set(record.id, record);

    const bucket = this.getOrCreateBucket(formatBoliviaDateKey(now));
    bucket.orders += 1;
    bucket.revenueCents += payload.totalCents;
    this.saveNonPiiState();

    return this.toPublicOrderView(record);
  }

  listOrders(ctx: RLSContext): PublicOrderView[] {
    const all = Array.from(this.orders.values());
    const allowed = filterRowsByRLS(ctx, all);
    return allowed
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((row) => this.toPublicOrderView(row));
  }

  cancelOrder(ctx: RLSContext, orderId: string): PublicOrderView {
    const row = this.orders.get(orderId);
    if (!row) {
      const err = new Error('Pedido no encontrado.');
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }
    assertRowAccess(ctx, row, 'delete');
    row.status = 'cancelled';
    this.orders.set(orderId, row);
    return this.toPublicOrderView(row);
  }

  listWishlist(ctx: RLSContext): string[] {
    const rows = filterRowsByRLS(ctx, Array.from(this.wishlists.values()));
    return rows.map((r) => r.productId);
  }

  toggleWishlist(ctx: RLSContext, productId: string): { saved: boolean; productIds: string[] } {
    const existing = Array.from(this.wishlists.values()).find(
      (r) => r.ownerId === ctx.principalId && r.productId === productId,
    );

    if (existing) {
      assertRowAccess(ctx, existing, 'delete');
      this.wishlists.delete(existing.id);
      return { saved: false, productIds: this.listWishlist(ctx) };
    }

    const row: WishlistRow = {
      id: `wsh_${crypto.randomUUID()}`,
      ownerId: ctx.principalId,
      productId,
      createdAt: new Date().toISOString(),
    };
    assertRowAccess(ctx, row, 'insert');
    this.wishlists.set(row.id, row);
    return { saved: true, productIds: this.listWishlist(ctx) };
  }

  getAdminAnalyticsSnapshot(ctx: RLSContext): AdminAnalyticsSnapshot {
    if (ctx.role !== 'admin') {
      const err = new Error('Acceso restringido al propietario de la tienda.');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }

    const today = this.getTodayAnalytics();
    const recentDays = this.getRecentDailyAnalytics(14);
    const totals = Array.from(this.dailyBuckets.values()).reduce(
      (acc, d) => {
        acc.uniqueVisitors += d.uniqueVisitorHashes.size;
        acc.pageViews += d.pageViews;
        acc.registrations += d.registrations;
        acc.orders += d.orders;
        acc.revenueCents += d.revenueCents;
        return acc;
      },
      { uniqueVisitors: 0, pageViews: 0, registrations: 0, orders: 0, revenueCents: 0 },
    );

    return {
      today,
      recentDays,
      totals,
      channels: getChannelConfigurationStatus(),
      recentVisits: [...this.recentVisits],
      recentRegistrations: [...this.recentRegistrations],
      orders: this.listOrders(ctx),
      notifications: [...this.notifications],
    };
  }

  private toPublicOrderView(row: StoredOrder): PublicOrderView {
    const decryptedJson = decryptField(row.encryptedShippingPayload);
    const shipping = JSON.parse(decryptedJson) as PublicOrderView['shipping'];
    return {
      id: row.id,
      orderCode: row.orderCode,
      items: row.items,
      totalCents: row.totalCents,
      shipping,
      encryptedAtRest: true,
      status: row.status,
      createdAt: row.createdAt,
    };
  }
}

export const store = new EncryptedStore();
