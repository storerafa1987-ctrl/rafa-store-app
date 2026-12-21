import crypto from 'node:crypto';

const EPHEMERAL_SESSION_SECRET = crypto.randomBytes(32);
const EPHEMERAL_ENCRYPTION_SECRET = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envVal = process.env.SESSION_SECRET?.trim();
  if (envVal && envVal.length >= 16) {
    return crypto.createHash('sha256').update(envVal).digest();
  }
  return EPHEMERAL_SESSION_SECRET;
}

function getEncryptionKey(): Buffer {
  const envVal = process.env.DATA_ENCRYPTION_KEY?.trim();
  if (envVal && envVal.length >= 16) {
    return crypto.createHash('sha256').update(envVal).digest();
  }
  return EPHEMERAL_ENCRYPTION_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const original = Buffer.from(originalHex, 'hex');
    if (derived.length !== original.length) return false;
    return crypto.timingSafeEqual(derived, original);
  } catch {
    return false;
  }
}

/**
 * AES-256-GCM authenticated encryption at rest for sensitive PII (shipping address, phone, notes).
 * Format: v1:<ivHex>:<authTagHex>:<ciphertextHex>
 */
export function encryptField(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptField(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new Error('Invalid encrypted payload format');
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export interface SessionClaims {
  sub: string;
  email: string;
  name: string;
  role: 'customer' | 'guest' | 'admin';
  jti: string;
  iat: number;
  exp: number;
}

const revokedTokenIds = new Set<string>();

export function getDefaultSessionTtlSeconds(): number {
  const parsed = Number(process.env.SESSION_TTL_SECONDS);
  if (Number.isFinite(parsed) && parsed >= 60 && parsed <= 86400) {
    return Math.floor(parsed);
  }
  return 900; // 15 minutes default expiration
}

export function signSessionToken(
  claims: Omit<SessionClaims, 'jti' | 'iat' | 'exp'>,
  ttlSeconds = getDefaultSessionTtlSeconds(),
): { token: string; claims: SessionClaims } {
  const nowSec = Math.floor(Date.now() / 1000);
  const fullClaims: SessionClaims = {
    ...claims,
    jti: crypto.randomUUID(),
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const headerB64 = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const bodyB64 = Buffer.from(JSON.stringify(fullClaims)).toString('base64url');
  const signingInput = `${headerB64}.${bodyB64}`;
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(signingInput)
    .digest('base64url');
  return { token: `${signingInput}.${sig}`, claims: fullClaims };
}

export function verifySessionToken(
  token: string,
  nowSec = Math.floor(Date.now() / 1000),
): { valid: true; claims: SessionClaims } | { valid: false; reason: 'malformed' | 'signature' | 'expired' | 'revoked' } {
  if (!token || typeof token !== 'string') {
    return { valid: false, reason: 'malformed' };
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'malformed' };
  }
  const [headerB64, bodyB64, sigB64] = parts;
  const signingInput = `${headerB64}.${bodyB64}`;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(signingInput)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return { valid: false, reason: 'signature' };
  }

  try {
    const parsed = JSON.parse(Buffer.from(bodyB64, 'base64url').toString('utf8')) as SessionClaims;
    if (!parsed.sub || !parsed.jti || typeof parsed.exp !== 'number') {
      return { valid: false, reason: 'malformed' };
    }
    if (revokedTokenIds.has(parsed.jti)) {
      return { valid: false, reason: 'revoked' };
    }
    if (parsed.exp <= nowSec) {
      return { valid: false, reason: 'expired' };
    }
    return { valid: true, claims: parsed };
  } catch {
    return { valid: false, reason: 'malformed' };
  }
}

export function revokeToken(jti: string): void {
  if (jti) {
    revokedTokenIds.add(jti);
  }
}
