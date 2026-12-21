import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import { PRODUCT_MAP, PRODUCTS, type ProductCategory } from '../shared/catalog.ts';
import {
  getDefaultSessionTtlSeconds,
  revokeToken,
  signSessionToken,
  verifySessionToken,
  type SessionClaims,
} from './crypto.ts';
import {
  buildDailyReportMessage,
  buildOrderNotificationMessage,
  buildRegistrationNotificationMessage,
  buildVisitNotificationMessage,
  dispatchMerchantNotification,
  getMerchantEmail,
} from './notifications.ts';
import type { RLSContext } from './rls.ts';
import {
  createRateLimitMiddleware,
  extractClientIp,
  hasPrototypePollutionKey,
  sanitizeText,
  SlidingWindowRateLimiter,
  validateCustomerName,
  validateEmail,
  validateOrderPayload,
  validatePassword,
} from './security.ts';
import { store } from './store.ts';

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS) || 60_000;
const maxGlobal = Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 120;
const maxAuthFailures = Number(process.env.IP_AUTH_MAX_FAILURES) || 5;

export const globalLimiter = new SlidingWindowRateLimiter(windowMs, maxGlobal, maxAuthFailures);
export const authLimiter = new SlidingWindowRateLimiter(60_000, 15, maxAuthFailures);
export const checkoutLimiter = new SlidingWindowRateLimiter(60_000, 12, maxAuthFailures);
export const visitLimiter = new SlidingWindowRateLimiter(60_000, 45, maxAuthFailures);

interface AuthenticatedRequest extends Request {
  session?: SessionClaims;
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

function resolveSessionOrGuest(req: Request): { ctx: RLSContext; claims: SessionClaims } | null {
  const bearer = getBearerToken(req);
  if (bearer) {
    const verified = verifySessionToken(bearer);
    if (verified.valid) {
      return {
        ctx: { principalId: verified.claims.sub, role: verified.claims.role },
        claims: verified.claims,
      };
    }
  }

  const guestHeader = req.headers['x-guest-session'];
  if (typeof guestHeader === 'string' && guestHeader.trim()) {
    const verified = verifySessionToken(guestHeader.trim());
    if (verified.valid && verified.claims.role === 'guest') {
      return {
        ctx: { principalId: verified.claims.sub, role: 'guest' },
        claims: verified.claims,
      };
    }
  }
  return null;
}

function requireStrictAuth(req: AuthenticatedRequest, res: Response): SessionClaims | null {
  const bearer = getBearerToken(req);
  if (!bearer) {
    res.status(401).json({ error: 'Sesión requerida. Inicia sesión para continuar.', code: 'AUTH_REQUIRED' });
    return null;
  }
  const verified = verifySessionToken(bearer);
  if (!verified.valid) {
    const msg =
      verified.reason === 'expired'
        ? 'Tu sesión ha expirado. Inicia sesión nuevamente o renuévala.'
        : 'Token de sesión inválido o revocado.';
    res.status(401).json({ error: msg, code: `TOKEN_${verified.reason.toUpperCase()}` });
    return null;
  }
  return verified.claims;
}

function requireAdminAuth(req: AuthenticatedRequest, res: Response): SessionClaims | null {
  const claims = requireStrictAuth(req, res);
  if (!claims) return null;
  if (claims.role !== 'admin') {
    res.status(403).json({ error: 'Acceso restringido al propietario de la tienda.', code: 'ADMIN_REQUIRED' });
    return null;
  }
  return claims;
}

export function createApiRouter() {
  const router = express.Router();

  router.use(createRateLimitMiddleware(globalLimiter, 'global'));

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'rafa-store-api',
      security: {
        rateLimiting: true,
        ipLimiting: true,
        encryption: 'AES-256-GCM',
        passwordHashing: 'scrypt',
        rls: 'enforced',
        sessionTtlSeconds: getDefaultSessionTtlSeconds(),
        cors: 'allowlist',
      },
      limiterStats: globalLimiter.getStats(),
    });
  });

  router.get('/products', (req, res) => {
    const rawCat = sanitizeText(req.query.category, 32) as ProductCategory | 'all' | '';
    const rawQuery = sanitizeText(req.query.q, 64).toLowerCase();

    let list = PRODUCTS;
    if (rawCat && rawCat !== 'all') {
      list = list.filter((item) => item.category === rawCat);
    }
    if (rawQuery) {
      list = list.filter(
        (item) =>
          item.name.toLowerCase().includes(rawQuery) ||
          item.subtitle.toLowerCase().includes(rawQuery) ||
          item.categoryLabel.toLowerCase().includes(rawQuery),
      );
    }
    res.json({ products: list, total: list.length });
  });

  router.post('/analytics/visit', createRateLimitMiddleware(visitLimiter, 'visit'), async (req, res) => {
    if (!req.body || typeof req.body !== 'object' || hasPrototypePollutionKey(req.body)) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }

    const ip = extractClientIp(req);
    const ua = sanitizeText(req.headers['user-agent'] || '', 120);
    const rawVisitorId = sanitizeText(req.body.visitorId, 80);
    const visitorKey = rawVisitorId.length >= 8 ? rawVisitorId : `${ip}:${ua}`;
    const pagePath = sanitizeText(req.body.pagePath || '/', 120) || '/';
    const referrer = sanitizeText(req.body.referrer || 'Directo', 160) || 'Directo';
    const deviceType = sanitizeText(req.body.deviceType || 'Web', 40) || 'Web';

    const recorded = store.recordVisit({
      visitorKey,
      pagePath,
      referrer,
      deviceType,
    });

    if (recorded.isNewUniqueToday) {
      try {
        const msg = buildVisitNotificationMessage(recorded.visit, recorded.today);
        const dispatchRecord = await dispatchMerchantNotification(msg);
        store.addNotificationLog(dispatchRecord);
      } catch {
        // Notification failure never blocks visitor storefront access
      }
    }

    res.status(201).json({
      ok: true,
      date: recorded.today.date,
      isNewUniqueToday: recorded.isNewUniqueToday,
    });
  });

  router.post('/guest-session', (_req, res) => {
    const guestId = `gst_${crypto.randomUUID()}`;
    const { token, claims } = signSessionToken(
      {
        sub: guestId,
        email: 'invitado@rafastore.local',
        name: 'Invitado',
        role: 'guest',
      },
      3600,
    );
    res.status(201).json({
      token,
      principalId: claims.sub,
      expiresAt: claims.exp * 1000,
      role: 'guest',
    });
  });

  router.post('/auth/register', createRateLimitMiddleware(authLimiter, 'auth'), async (req, res) => {
    if (!req.body || typeof req.body !== 'object' || hasPrototypePollutionKey(req.body)) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }
    const nameRes = validateCustomerName(req.body.name);
    if (!nameRes.ok) {
      res.status(400).json({ error: nameRes.error });
      return;
    }
    const emailRes = validateEmail(req.body.email);
    if (!emailRes.ok) {
      res.status(400).json({ error: emailRes.error });
      return;
    }
    const passRes = validatePassword(req.body.password);
    if (!passRes.ok) {
      res.status(400).json({ error: passRes.error });
      return;
    }

    try {
      const user = store.registerUser(nameRes.value, emailRes.value, passRes.value);
      const { token, claims } = signSessionToken({
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
      });

      try {
        const msg = buildRegistrationNotificationMessage(user, store.getTodayAnalytics());
        const dispatchRecord = await dispatchMerchantNotification(msg);
        store.addNotificationLog(dispatchRecord);
      } catch {
        // Notification failure never blocks customer account registration
      }

      res.status(201).json({
        token,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
        expiresAt: claims.exp * 1000,
        ttlSeconds: claims.exp - claims.iat,
      });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  router.post('/auth/login', createRateLimitMiddleware(authLimiter, 'auth'), (req, res) => {
    if (!req.body || typeof req.body !== 'object' || hasPrototypePollutionKey(req.body)) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }
    const ip = extractClientIp(req);
    const emailRes = validateEmail(req.body.email);
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!emailRes.ok || !password) {
      res.status(400).json({ error: 'Ingresa correo y contraseña válidos.' });
      return;
    }

    const user = store.authenticateUser(emailRes.value, password);
    if (!user) {
      const failState = authLimiter.recordAuthFailure(ip);
      globalLimiter.recordAuthFailure(ip);
      if (failState.locked) {
        res.status(429).json({
          error: 'IP bloqueada temporalmente tras múltiples intentos fallidos.',
          code: 'IP_TEMP_BLOCKED',
        });
        return;
      }
      res.status(401).json({
        error: `Credenciales incorrectas. Te quedan ${failState.attemptsLeft} intentos.`,
        code: 'INVALID_CREDENTIALS',
      });
      return;
    }

    authLimiter.clearAuthFailures(ip);
    globalLimiter.clearAuthFailures(ip);

    const { token, claims } = signSessionToken({
      sub: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });
    res.json({
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
      expiresAt: claims.exp * 1000,
      ttlSeconds: claims.exp - claims.iat,
    });
  });

  router.post('/auth/refresh', (req, res) => {
    const claims = requireStrictAuth(req, res);
    if (!claims) return;
    revokeToken(claims.jti);
    const { token, claims: nextClaims } = signSessionToken({
      sub: claims.sub,
      email: claims.email,
      name: claims.name,
      role: claims.role,
    });
    res.json({
      token,
      user: { id: nextClaims.sub, name: nextClaims.name, email: nextClaims.email, role: nextClaims.role },
      expiresAt: nextClaims.exp * 1000,
      ttlSeconds: nextClaims.exp - nextClaims.iat,
    });
  });

  router.post('/auth/logout', (req, res) => {
    const bearer = getBearerToken(req);
    if (bearer) {
      const verified = verifySessionToken(bearer);
      if (verified.valid) {
        revokeToken(verified.claims.jti);
      }
    }
    res.json({ ok: true });
  });

  router.get('/auth/me', (req, res) => {
    const claims = requireStrictAuth(req, res);
    if (!claims) return;
    const nowSec = Math.floor(Date.now() / 1000);
    res.json({
      user: { id: claims.sub, name: claims.name, email: claims.email, role: claims.role },
      expiresAt: claims.exp * 1000,
      remainingSeconds: Math.max(0, claims.exp - nowSec),
    });
  });

  router.get('/orders', (req, res) => {
    const resolved = resolveSessionOrGuest(req);
    if (!resolved) {
      res.status(401).json({ error: 'Inicia sesión o usa una sesión de invitado para ver pedidos.' });
      return;
    }
    const orders = store.listOrders(resolved.ctx);
    res.json({ orders });
  });

  router.post('/orders', createRateLimitMiddleware(checkoutLimiter, 'checkout'), async (req, res) => {
    const resolved = resolveSessionOrGuest(req);
    if (!resolved) {
      res.status(401).json({ error: 'Sesión no válida o expirada. Continúa como invitado o inicia sesión.' });
      return;
    }

    const parsed = validateOrderPayload(req.body);
    if (!parsed.ok) {
      res.status(400).json({ error: parsed.error });
      return;
    }

    // Authoritative server-side pricing calculation (never trust client price)
    let totalCents = 0;
    const lineItems = [];
    for (const item of parsed.data.items) {
      const product = PRODUCT_MAP.get(item.productId);
      if (!product) {
        res.status(400).json({ error: `Producto no encontrado: ${item.productId}` });
        return;
      }
      totalCents += product.priceCents * item.quantity;
      lineItems.push({
        productId: product.id,
        name: product.name,
        sku: product.sku,
        quantity: item.quantity,
        unitPriceCents: product.priceCents,
        selectedColor: item.selectedColor,
      });
    }

    const order = store.createOrder(resolved.ctx, {
      items: lineItems,
      totalCents,
      shipping: {
        customerName: parsed.data.customerName,
        customerEmail: parsed.data.customerEmail,
        phone: parsed.data.phone,
        shippingAddress: parsed.data.shippingAddress,
        notes: parsed.data.notes,
      },
    });

    let merchantNotification: {
      targetEmail: string;
      targetPhone: string;
      emailStatus: string;
      whatsappStatus: string;
      whatsappUrl: string;
      mailtoUrl: string;
    } | null = null;

    try {
      const msg = buildOrderNotificationMessage(order, store.getTodayAnalytics());
      const dispatchRecord = await dispatchMerchantNotification(msg);
      store.addNotificationLog(dispatchRecord);
      merchantNotification = {
        targetEmail: dispatchRecord.targetEmail,
        targetPhone: dispatchRecord.targetPhone,
        emailStatus: dispatchRecord.emailStatus,
        whatsappStatus: dispatchRecord.whatsappStatus,
        whatsappUrl: dispatchRecord.whatsappUrl,
        mailtoUrl: dispatchRecord.mailtoUrl,
      };
    } catch {
      // Never block order confirmation if external notification channel fails
    }

    res.status(201).json({ order, merchantNotification });
  });

  router.delete('/orders/:id', (req, res) => {
    const resolved = resolveSessionOrGuest(req);
    if (!resolved) {
      res.status(401).json({ error: 'No autorizado.' });
      return;
    }
    const orderId = sanitizeText(req.params.id, 64);
    try {
      const order = store.cancelOrder(resolved.ctx, orderId);
      res.json({ order });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  router.get('/wishlist', (req, res) => {
    const resolved = resolveSessionOrGuest(req);
    if (!resolved) {
      res.json({ productIds: [] });
      return;
    }
    res.json({ productIds: store.listWishlist(resolved.ctx) });
  });

  router.post('/wishlist/toggle', (req, res) => {
    const resolved = resolveSessionOrGuest(req);
    if (!resolved) {
      res.status(401).json({ error: 'Activa una sesión (o modo invitado) para guardar favoritos.' });
      return;
    }
    if (!req.body || hasPrototypePollutionKey(req.body)) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }
    const productId = sanitizeText(req.body.productId, 64);
    if (!PRODUCT_MAP.has(productId)) {
      res.status(404).json({ error: 'Producto no encontrado.' });
      return;
    }
    const result = store.toggleWishlist(resolved.ctx, productId);
    res.json(result);
  });

  // ================= OWNER ANALYTICS & NOTIFICATION CENTER =================
  router.get('/admin/status', (_req, res) => {
    res.json(store.getAdminAuthStatus());
  });

  router.post('/admin/setup', createRateLimitMiddleware(authLimiter, 'admin-setup'), (req, res) => {
    if (!req.body || typeof req.body !== 'object' || hasPrototypePollutionKey(req.body)) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }
    const passRes = validatePassword(req.body.password);
    if (!passRes.ok) {
      res.status(400).json({ error: passRes.error });
      return;
    }
    try {
      store.claimAdminPassword(passRes.value);
      const adminEmail = getMerchantEmail();
      const { token, claims } = signSessionToken({
        sub: 'admin_owner',
        email: adminEmail,
        name: 'Propietario Rafa Store',
        role: 'admin',
      });
      res.status(201).json({
        token,
        adminEmail,
        expiresAt: claims.exp * 1000,
      });
    } catch (err) {
      const status = (err as Error & { statusCode?: number }).statusCode || 400;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  router.post('/admin/login', createRateLimitMiddleware(authLimiter, 'admin-login'), (req, res) => {
    if (!req.body || typeof req.body !== 'object' || hasPrototypePollutionKey(req.body)) {
      res.status(400).json({ error: 'Solicitud inválida.' });
      return;
    }
    const ip = extractClientIp(req);
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    if (!password || !store.verifyAdminPassword(password)) {
      const failState = authLimiter.recordAuthFailure(ip);
      globalLimiter.recordAuthFailure(ip);
      if (failState.locked) {
        res.status(429).json({
          error: 'IP bloqueada temporalmente tras múltiples intentos fallidos.',
          code: 'IP_TEMP_BLOCKED',
        });
        return;
      }
      res.status(401).json({
        error: `Contraseña de propietario incorrecta. Te quedan ${failState.attemptsLeft} intentos.`,
        code: 'INVALID_ADMIN_CREDENTIALS',
      });
      return;
    }

    authLimiter.clearAuthFailures(ip);
    globalLimiter.clearAuthFailures(ip);
    const adminEmail = getMerchantEmail();
    const { token, claims } = signSessionToken({
      sub: 'admin_owner',
      email: adminEmail,
      name: 'Propietario Rafa Store',
      role: 'admin',
    });
    res.json({
      token,
      adminEmail,
      expiresAt: claims.exp * 1000,
    });
  });

  router.get('/admin/analytics', (req, res) => {
    const claims = requireAdminAuth(req, res);
    if (!claims) return;
    const snapshot = store.getAdminAnalyticsSnapshot({ principalId: claims.sub, role: 'admin' });
    res.json(snapshot);
  });

  router.post('/admin/send-daily-report', async (req, res) => {
    const claims = requireAdminAuth(req, res);
    if (!claims) return;
    const snapshot = store.getAdminAnalyticsSnapshot({ principalId: claims.sub, role: 'admin' });
    const msg = buildDailyReportMessage(snapshot.today, snapshot.recentDays);
    const dispatchRecord = await dispatchMerchantNotification(msg);
    store.addNotificationLog(dispatchRecord);
    res.json({
      dispatch: dispatchRecord,
      snapshot: store.getAdminAnalyticsSnapshot({ principalId: claims.sub, role: 'admin' }),
    });
  });

  return router;
}
