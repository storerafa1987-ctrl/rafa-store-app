import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailyReportMessage,
  buildMailtoUrl,
  buildOrderNotificationMessage,
  buildRegistrationNotificationMessage,
  buildVisitNotificationMessage,
  buildWhatsAppDirectUrl,
  DEFAULT_MERCHANT_EMAIL,
  DEFAULT_MERCHANT_PHONE,
  escapeHtml,
  formatBoliviaDateKey,
  getMerchantEmail,
  getMerchantPhone,
} from './notifications.ts';
import { store, type PublicOrderView } from './store.ts';

test('default merchant targets match store.rafa.1987@gmail.com and +59177394628', () => {
  assert.equal(getMerchantEmail(), DEFAULT_MERCHANT_EMAIL);
  assert.equal(getMerchantPhone(), DEFAULT_MERCHANT_PHONE);
  assert.equal(DEFAULT_MERCHANT_EMAIL, 'store.rafa.1987@gmail.com');
  assert.equal(DEFAULT_MERCHANT_PHONE, '+59177394628');
});

test('notification message builders escape HTML and include daily analytics', () => {
  const daily = {
    date: '2026-12-17',
    uniqueVisitors: 12,
    pageViews: 29,
    registrations: 3,
    orders: 2,
    revenueCents: 35000,
  };

  const sampleOrder: PublicOrderView = {
    id: 'ord_test_1',
    orderCode: 'RS-TEST01',
    items: [
      {
        productId: 'gafas-visor-espejo-dorado',
        name: 'Gafas Visor Espejo Oro',
        sku: 'RS-OPT-012',
        quantity: 1,
        unitPriceCents: 15000,
        selectedColor: 'Oro Espejo',
      },
    ],
    totalCents: 15000,
    shipping: {
      customerName: 'Lucía <script>alert(1)</script>',
      customerEmail: 'lucia@example.com',
      phone: '77001122',
      shippingAddress: 'Av. Cristo Redentor 450',
      notes: 'Llamar al llegar',
    },
    encryptedAtRest: true,
    status: 'confirmed',
    createdAt: '2026-12-17T15:00:00.000Z',
  };

  const orderMsg = buildOrderNotificationMessage(sampleOrder, daily);
  assert.ok(orderMsg.subject.includes('RS-TEST01'));
  assert.ok(orderMsg.textBody.includes('150 Bs'));
  assert.ok(orderMsg.textBody.includes('Personas únicas hoy: 12'));
  assert.equal(orderMsg.htmlBody.includes('<script>'), false);
  assert.ok(orderMsg.htmlBody.includes('&lt;script&gt;'));

  const regMsg = buildRegistrationNotificationMessage(
    { name: 'Carlos Perez', email: 'carlos@example.com', createdAt: '2026-12-17T15:05:00.000Z' },
    daily,
  );
  assert.ok(regMsg.textBody.includes('Carlos Perez'));
  assert.ok(regMsg.textBody.includes('Registros hoy: 3'));

  const visitMsg = buildVisitNotificationMessage(
    {
      pagePath: '/',
      referrer: 'Instagram',
      deviceType: 'Móvil',
      timestamp: '2026-12-17T15:10:00.000Z',
    },
    daily,
  );
  assert.ok(visitMsg.textBody.includes('Personas únicas hoy: 12'));
  assert.ok(visitMsg.textBody.includes('Instagram'));

  const reportMsg = buildDailyReportMessage(daily, [daily]);
  assert.ok(reportMsg.subject.includes('12 personas hoy'));
  assert.ok(reportMsg.textBody.includes('Ingresos hoy: 350 Bs'));

  const waUrl = buildWhatsAppDirectUrl(DEFAULT_MERCHANT_PHONE, 'Hola prueba');
  assert.ok(waUrl.startsWith('https://wa.me/59177394628?text='));

  const mailUrl = buildMailtoUrl(DEFAULT_MERCHANT_EMAIL, 'Asunto', 'Cuerpo');
  assert.ok(mailUrl.startsWith('mailto:store.rafa.1987%40gmail.com?'));
  assert.equal(escapeHtml('<b>ok</b>'), '&lt;b&gt;ok&lt;/b&gt;');
});

test('store tracks daily unique visitors, registrations, orders, and enforces admin-only analytics RLS', () => {
  const day = new Date('2026-12-17T16:00:00.000Z');
  const expectedDate = formatBoliviaDateKey(day);

  const first = store.recordVisit({
    visitorKey: 'visitor-unit-test-alpha',
    pagePath: '/',
    referrer: 'Directo',
    deviceType: 'Escritorio',
    now: day,
  });
  assert.equal(first.visit.date, expectedDate);
  assert.equal(first.isNewUniqueToday, true);

  const repeat = store.recordVisit({
    visitorKey: 'visitor-unit-test-alpha',
    pagePath: '/',
    referrer: 'Directo',
    deviceType: 'Escritorio',
    now: day,
  });
  assert.equal(repeat.isNewUniqueToday, false);
  assert.equal(repeat.today.uniqueVisitors, first.today.uniqueVisitors);
  assert.equal(repeat.today.pageViews, first.today.pageViews + 1);

  assert.throws(() => {
    store.getAdminAnalyticsSnapshot({ principalId: 'usr_customer', role: 'customer' });
  });

  const adminSnapshot = store.getAdminAnalyticsSnapshot({ principalId: 'admin_owner', role: 'admin' });
  assert.equal(adminSnapshot.channels.targetEmail, 'store.rafa.1987@gmail.com');
  assert.equal(adminSnapshot.channels.targetPhone, '+59177394628');
  assert.ok(adminSnapshot.recentDays.length >= 1);
});
