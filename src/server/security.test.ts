import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptField,
  encryptField,
  hashPassword,
  revokeToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './crypto.ts';
import { assertRowAccess, filterRowsByRLS } from './rls.ts';
import {
  hasPrototypePollutionKey,
  sanitizeText,
  SlidingWindowRateLimiter,
  validateOrderPayload,
} from './security.ts';

test('password hashing uses salt and verifies correctly', () => {
  const hash = hashPassword('RafaStore2026');
  assert.ok(hash.includes(':'));
  assert.equal(verifyPassword('RafaStore2026', hash), true);
  assert.equal(verifyPassword('WrongPass123', hash), false);
});

test('AES-256-GCM encryption round-trips sensitive shipping fields', () => {
  const secretAddress = 'Av. Reforma 420, Depto 9B, CDMX';
  const encrypted = encryptField(secretAddress);
  assert.ok(encrypted.startsWith('v1:'));
  assert.equal(encrypted.includes('Reforma'), false);
  assert.equal(decryptField(encrypted), secretAddress);
});

test('session tokens enforce expiration and revocation', () => {
  const { token, claims } = signSessionToken(
    { sub: 'usr_1', email: 'ana@rafa.store', name: 'Ana', role: 'customer' },
    120,
  );
  const validNow = verifySessionToken(token, claims.iat + 10);
  assert.equal(validNow.valid, true);

  const expiredCheck = verifySessionToken(token, claims.exp + 1);
  assert.equal(expiredCheck.valid, false);
  if (!expiredCheck.valid) {
    assert.equal(expiredCheck.reason, 'expired');
  }

  revokeToken(claims.jti);
  const revokedCheck = verifySessionToken(token, claims.iat + 10);
  assert.equal(revokedCheck.valid, false);
  if (!revokedCheck.valid) {
    assert.equal(revokedCheck.reason, 'revoked');
  }
});

test('RLS isolates rows strictly by principalId', () => {
  const rows = [
    { id: 'ord_1', ownerId: 'usr_a' },
    { id: 'ord_2', ownerId: 'usr_b' },
  ];
  const visibleToA = filterRowsByRLS({ principalId: 'usr_a', role: 'customer' }, rows);
  assert.deepEqual(visibleToA.map((r) => r.id), ['ord_1']);

  assert.throws(() => {
    assertRowAccess({ principalId: 'usr_a', role: 'customer' }, rows[1], 'delete');
  });
});

test('input sanitization blocks HTML/XSS and prototype pollution', () => {
  assert.equal(sanitizeText('<script>alert(1)</script>  Hola   Mundo '), 'alert(1) Hola Mundo');
  assert.equal(hasPrototypePollutionKey(JSON.parse('{"__proto__":{"admin":true}}')), true);

  const badOrder = validateOrderPayload({
    customerName: 'A',
    customerEmail: 'not-an-email',
    phone: '123',
    shippingAddress: 'short',
    items: [],
  });
  assert.equal(badOrder.ok, false);
});

test('rate limiter and IP blocking trigger cleanly', () => {
  const limiter = new SlidingWindowRateLimiter(60_000, 2, 2, 30_000);
  assert.equal(limiter.consume('ip:1.2.3.4', 1000).allowed, true);
  assert.equal(limiter.consume('ip:1.2.3.4', 1001).allowed, true);
  assert.equal(limiter.consume('ip:1.2.3.4', 1002).allowed, false);

  assert.equal(limiter.recordAuthFailure('1.2.3.4', 2000).locked, false);
  assert.equal(limiter.recordAuthFailure('1.2.3.4', 2001).locked, true);
  assert.equal(limiter.isIpBlocked('1.2.3.4', 2002).blocked, true);
});
