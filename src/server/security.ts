import type { NextFunction, Request, Response } from 'express';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function hasPrototypePollutionKey(value: unknown, depth = 0): boolean {
  if (depth > 8 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value)) {
    return value.some((item) => hasPrototypePollutionKey(item, depth + 1));
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(record)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (hasPrototypePollutionKey(record[key], depth + 1)) return true;
  }
  return false;
}

/**
 * Sanitizes text input against control chars, HTML/script tags, and excessive whitespace.
 */
export function sanitizeText(input: unknown, maxLength = 240): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

export function validateEmail(email: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = sanitizeText(email, 160).toLowerCase();
  const re = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/;
  if (!cleaned || !re.test(cleaned)) {
    return { ok: false, error: 'Ingresa un correo electrónico válido.' };
  }
  return { ok: true, value: cleaned };
}

export function validatePassword(password: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof password !== 'string') {
    return { ok: false, error: 'Contraseña requerida.' };
  }
  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: 'La contraseña debe tener entre 8 y 128 caracteres.' };
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return { ok: false, error: 'Incluye al menos una letra y un número en tu contraseña.' };
  }
  return { ok: true, value: password };
}

export function validateCustomerName(name: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = sanitizeText(name, 80);
  if (cleaned.length < 2) {
    return { ok: false, error: 'El nombre debe tener al menos 2 caracteres.' };
  }
  return { ok: true, value: cleaned };
}

export function validatePhone(phone: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = sanitizeText(phone, 30);
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) {
    return { ok: false, error: 'Ingresa un teléfono válido (7 a 15 dígitos).' };
  }
  return { ok: true, value: cleaned };
}

export function validateAddress(address: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = sanitizeText(address, 220);
  if (cleaned.length < 8) {
    return { ok: false, error: 'Ingresa una dirección completa de entrega.' };
  }
  return { ok: true, value: cleaned };
}

export interface OrderItemInput {
  productId: string;
  quantity: number;
  selectedColor?: string;
}

export function validateOrderPayload(body: unknown):
  | {
      ok: true;
      data: {
        customerName: string;
        customerEmail: string;
        phone: string;
        shippingAddress: string;
        notes: string;
        items: OrderItemInput[];
      };
    }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body) || hasPrototypePollutionKey(body)) {
    return { ok: false, error: 'Carga de pedido inválida.' };
  }
  const raw = body as Record<string, unknown>;

  const nameRes = validateCustomerName(raw.customerName);
  if (!nameRes.ok) return nameRes;

  const emailRes = validateEmail(raw.customerEmail);
  if (!emailRes.ok) return emailRes;

  const phoneRes = validatePhone(raw.phone);
  if (!phoneRes.ok) return phoneRes;

  const addrRes = validateAddress(raw.shippingAddress);
  if (!addrRes.ok) return addrRes;

  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 20) {
    return { ok: false, error: 'Tu bolsa debe contener entre 1 y 20 artículos.' };
  }

  const sanitizedItems: OrderItemInput[] = [];
  for (const entry of raw.items) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: 'Artículo de pedido inválido.' };
    }
    const item = entry as Record<string, unknown>;
    const productId = sanitizeText(item.productId, 64);
    const qty = Number(item.quantity);
    if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 10) {
      return { ok: false, error: 'Cantidad inválida por producto (1 a 10 unidades).' };
    }
    const selectedColor = item.selectedColor ? sanitizeText(item.selectedColor, 48) : undefined;
    sanitizedItems.push({ productId, quantity: qty, selectedColor });
  }

  return {
    ok: true,
    data: {
      customerName: nameRes.value,
      customerEmail: emailRes.value,
      phone: phoneRes.value,
      shippingAddress: addrRes.value,
      notes: sanitizeText(raw.notes ?? '', 200),
      items: sanitizedItems,
    },
  };
}

export function extractClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || '127.0.0.1';
}

interface BucketEntry {
  timestamps: number[];
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, BucketEntry>();
  private blockedIps = new Map<string, { blockedUntil: number; failures: number }>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly maxAuthFailures: number;
  private readonly blockDurationMs: number;

  constructor(
    windowMs: number,
    maxRequests: number,
    maxAuthFailures = 5,
    blockDurationMs = 5 * 60 * 1000,
  ) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.maxAuthFailures = maxAuthFailures;
    this.blockDurationMs = blockDurationMs;
  }

  consume(key: string, now = Date.now()): { allowed: boolean; remaining: number; resetSeconds: number } {
    const entry = this.buckets.get(key) ?? { timestamps: [] };
    const cutoff = now - this.windowMs;
    entry.timestamps = entry.timestamps.filter((ts) => ts > cutoff);

    if (entry.timestamps.length >= this.maxRequests) {
      const oldest = entry.timestamps[0] ?? now;
      const resetSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, entry);
      return { allowed: false, remaining: 0, resetSeconds };
    }

    entry.timestamps.push(now);
    this.buckets.set(key, entry);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - entry.timestamps.length),
      resetSeconds: Math.ceil(this.windowMs / 1000),
    };
  }

  isIpBlocked(ip: string, now = Date.now()): { blocked: boolean; retryAfterSeconds: number } {
    const record = this.blockedIps.get(ip);
    if (!record) return { blocked: false, retryAfterSeconds: 0 };
    if (record.blockedUntil > now) {
      return {
        blocked: true,
        retryAfterSeconds: Math.max(1, Math.ceil((record.blockedUntil - now) / 1000)),
      };
    }
    if (record.blockedUntil > 0 && record.blockedUntil <= now) {
      this.blockedIps.delete(ip);
    }
    return { blocked: false, retryAfterSeconds: 0 };
  }

  recordAuthFailure(ip: string, now = Date.now()): { locked: boolean; attemptsLeft: number } {
    const existing = this.blockedIps.get(ip) ?? { blockedUntil: 0, failures: 0 };
    const nextFailures = existing.failures + 1;
    if (nextFailures >= this.maxAuthFailures) {
      this.blockedIps.set(ip, {
        failures: nextFailures,
        blockedUntil: now + this.blockDurationMs,
      });
      return { locked: true, attemptsLeft: 0 };
    }
    this.blockedIps.set(ip, { failures: nextFailures, blockedUntil: 0 });
    return { locked: false, attemptsLeft: this.maxAuthFailures - nextFailures };
  }

  clearAuthFailures(ip: string): void {
    this.blockedIps.delete(ip);
  }

  getStats() {
    return {
      activeBuckets: this.buckets.size,
      blockedIpCount: Array.from(this.blockedIps.values()).filter((v) => v.blockedUntil > Date.now()).length,
      windowMs: this.windowMs,
      maxRequests: this.maxRequests,
      maxAuthFailures: this.maxAuthFailures,
    };
  }
}

export function createRateLimitMiddleware(limiter: SlidingWindowRateLimiter, prefix: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = extractClientIp(req);
    const blockStatus = limiter.isIpBlocked(ip);
    if (blockStatus.blocked) {
      res.setHeader('Retry-After', String(blockStatus.retryAfterSeconds));
      res.status(429).json({
        error: `Demasiados intentos desde tu IP. Intenta nuevamente en ${blockStatus.retryAfterSeconds}s.`,
        code: 'IP_TEMP_BLOCKED',
      });
      return;
    }

    const result = limiter.consume(`${prefix}:${ip}`);
    res.setHeader('RateLimit-Limit', String(limiter.getStats().maxRequests));
    res.setHeader('RateLimit-Remaining', String(result.remaining));
    res.setHeader('RateLimit-Reset', String(result.resetSeconds));

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.resetSeconds));
      res.status(429).json({
        error: 'Límite de solicitudes excedido. Espera unos segundos.',
        code: 'RATE_LIMIT_EXCEEDED',
      });
      return;
    }

    next();
  };
}

export function buildAllowedOrigins(req?: Request): Set<string> {
  const allowed = new Set<string>(['http://localhost:3000', 'http://127.0.0.1:3000']);
  const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  for (const origin of envOrigins) {
    allowed.add(origin);
  }
  if (process.env.APP_URL) {
    try {
      allowed.add(new URL(process.env.APP_URL).origin);
    } catch {
      // ignore invalid URL placeholder
    }
  }
  if (req) {
    const forwardedHost = req.headers['x-forwarded-host'];
    const host = (typeof forwardedHost === 'string' ? forwardedHost.split(',')[0].trim() : req.headers.host) || '';
    const protoHeader = req.headers['x-forwarded-proto'];
    const proto = typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol || 'http';
    if (host) {
      allowed.add(`${proto}://${host}`);
      allowed.add(`https://${host}`);
      allowed.add(`http://${host}`);
    }
  }
  return allowed;
}

export function corsMiddleware(req: Request, res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');

  if (origin) {
    const allowed = buildAllowedOrigins(req);
    if (!allowed.has(origin)) {
      res.status(403).json({
        error: 'Origen no autorizado por política CORS.',
        code: 'CORS_ORIGIN_DENIED',
      });
      return;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, X-Guest-Session',
  );
  res.setHeader('Access-Control-Max-Age', '600');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  next();
}
