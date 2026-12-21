import crypto from 'node:crypto';
import nodemailer from 'nodemailer';
import { formatPrice } from '../shared/catalog.ts';
import type { PublicOrderView } from './store.ts';

export const DEFAULT_MERCHANT_EMAIL = 'store.rafa.1987@gmail.com';
export const DEFAULT_MERCHANT_PHONE = '+59177394628';

export type NotificationEventType = 'order' | 'register' | 'visit' | 'daily_report';
export type DeliveryChannelStatus = 'sent' | 'pending_config' | 'failed';

export interface DailyAnalyticsSummary {
  date: string;
  uniqueVisitors: number;
  pageViews: number;
  registrations: number;
  orders: number;
  revenueCents: number;
}

export interface NotificationDispatchRecord {
  id: string;
  eventType: NotificationEventType;
  title: string;
  summary: string;
  targetEmail: string;
  targetPhone: string;
  emailStatus: DeliveryChannelStatus;
  whatsappStatus: DeliveryChannelStatus;
  emailProvider: string;
  whatsappProvider: string;
  whatsappUrl: string;
  mailtoUrl: string;
  createdAt: string;
  errorDetail?: string;
}

export interface ChannelConfigurationStatus {
  targetEmail: string;
  targetPhone: string;
  emailConfigured: boolean;
  emailProvider: 'smtp' | 'resend' | 'webhook' | 'none';
  whatsappConfigured: boolean;
  whatsappProvider: 'meta_cloud' | 'twilio' | 'webhook' | 'none';
}

export function getMerchantEmail(): string {
  const val = process.env.MERCHANT_EMAIL?.trim();
  return val && val.includes('@') ? val : DEFAULT_MERCHANT_EMAIL;
}

export function getMerchantPhone(): string {
  const val = process.env.MERCHANT_PHONE?.trim();
  if (!val) return DEFAULT_MERCHANT_PHONE;
  const digits = val.replace(/\D/g, '');
  return digits.length >= 7 ? (val.startsWith('+') ? val : `+${digits}`) : DEFAULT_MERCHANT_PHONE;
}

export function formatBoliviaDateKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function formatBoliviaTimestamp(isoOrDate: string | Date = new Date()): string {
  const dt = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('es-BO', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildWhatsAppDirectUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '') || '59177394628';
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildMailtoUrl(email: string, subject: string, body: string): string {
  const cleanEmail = email.trim() || DEFAULT_MERCHANT_EMAIL;
  return `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function isSafeWebhookUrl(rawUrl: string | undefined): string | null {
  if (!rawUrl || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getChannelConfigurationStatus(): ChannelConfigurationStatus {
  const targetEmail = getMerchantEmail();
  const targetPhone = getMerchantPhone();

  const hasSmtp = Boolean(process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim());
  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasWebhookEmail = Boolean(isSafeWebhookUrl(process.env.NOTIFY_WEBHOOK_URL));

  const emailProvider = hasSmtp
    ? 'smtp'
    : hasResend
      ? 'resend'
      : hasWebhookEmail
        ? 'webhook'
        : 'none';

  const hasMetaWa = Boolean(
    process.env.WHATSAPP_CLOUD_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );
  const hasTwilioWa = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_WHATSAPP_FROM?.trim(),
  );
  const hasWebhookWa = Boolean(isSafeWebhookUrl(process.env.WHATSAPP_WEBHOOK_URL));

  const whatsappProvider = hasMetaWa
    ? 'meta_cloud'
    : hasTwilioWa
      ? 'twilio'
      : hasWebhookWa
        ? 'webhook'
        : 'none';

  return {
    targetEmail,
    targetPhone,
    emailConfigured: emailProvider !== 'none',
    emailProvider,
    whatsappConfigured: whatsappProvider !== 'none',
    whatsappProvider,
  };
}

export interface FormattedNotificationPayload {
  eventType: NotificationEventType;
  title: string;
  summary: string;
  subject: string;
  textBody: string;
  htmlBody: string;
}

export function buildOrderNotificationMessage(
  order: PublicOrderView,
  daily: DailyAnalyticsSummary,
): FormattedNotificationPayload {
  const itemLines = order.items
    .map(
      (item) =>
        `• ${item.quantity}x ${item.name}${item.selectedColor ? ` (${item.selectedColor})` : ''} — ${formatPrice(
          item.unitPriceCents * item.quantity,
        )}`,
    )
    .join('\n');

  const itemHtml = order.items
    .map(
      (item) =>
        `<li><strong>${item.quantity}x</strong> ${escapeHtml(item.name)}${
          item.selectedColor ? ` (${escapeHtml(item.selectedColor)})` : ''
        } — <strong>${escapeHtml(formatPrice(item.unitPriceCents * item.quantity))}</strong></li>`,
    )
    .join('');

  const totalText = formatPrice(order.totalCents);
  const fecha = formatBoliviaTimestamp(order.createdAt);
  const subject = `Nueva compra ${order.orderCode} · ${totalText} — Rafa Store`;

  const textBody = [
    `NUEVA COMPRA EN RAFA STORE`,
    `Pedido: ${order.orderCode}`,
    `Fecha: ${fecha}`,
    ``,
    `CLIENTE:`,
    `Nombre: ${order.shipping.customerName}`,
    `Correo: ${order.shipping.customerEmail}`,
    `Teléfono: ${order.shipping.phone}`,
    `Dirección: ${order.shipping.shippingAddress}`,
    order.shipping.notes ? `Notas: ${order.shipping.notes}` : null,
    ``,
    `PRODUCTOS:`,
    itemLines,
    ``,
    `TOTAL VERIFICADO: ${totalText}`,
    ``,
    `ANÁLISIS DEL DÍA (${daily.date}):`,
    `Personas únicas hoy: ${daily.uniqueVisitors} | Visitas: ${daily.pageViews} | Registros: ${daily.registrations} | Compras: ${daily.orders}`,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#181615;background:#FAF8F5;padding:24px;border:1px solid #e5dfd5;border-radius:12px;">
      <h2 style="margin:0 0 8px;color:#181615;">Nueva compra en Rafa Store · ${escapeHtml(order.orderCode)}</h2>
      <p style="margin:0 0 16px;color:#5C554E;font-size:13px;">Fecha (Bolivia): ${escapeHtml(fecha)}</p>
      <div style="background:#fff;padding:16px;border-radius:8px;border:1px solid #ece6dc;margin-bottom:16px;">
        <p style="margin:0 0 6px;"><strong>Cliente:</strong> ${escapeHtml(order.shipping.customerName)}</p>
        <p style="margin:0 0 6px;"><strong>Correo:</strong> ${escapeHtml(order.shipping.customerEmail)}</p>
        <p style="margin:0 0 6px;"><strong>Teléfono:</strong> ${escapeHtml(order.shipping.phone)}</p>
        <p style="margin:0 0 6px;"><strong>Dirección:</strong> ${escapeHtml(order.shipping.shippingAddress)}</p>
        ${order.shipping.notes ? `<p style="margin:0;"><strong>Notas:</strong> ${escapeHtml(order.shipping.notes)}</p>` : ''}
      </div>
      <div style="background:#fff;padding:16px;border-radius:8px;border:1px solid #ece6dc;margin-bottom:16px;">
        <p style="margin:0 0 8px;"><strong>Detalle de productos:</strong></p>
        <ul style="margin:0;padding-left:18px;line-height:1.6;">${itemHtml}</ul>
        <p style="margin:12px 0 0;font-size:16px;"><strong>Total: ${escapeHtml(totalText)}</strong></p>
      </div>
      <p style="margin:0;font-size:12px;color:#5C554E;">
        Análisis (${escapeHtml(daily.date)}): ${daily.uniqueVisitors} personas hoy · ${daily.pageViews} visitas · ${daily.registrations} registros · ${daily.orders} compras.
      </p>
    </div>
  `.trim();

  return {
    eventType: 'order',
    title: `Compra ${order.orderCode} (${totalText})`,
    summary: `${order.shipping.customerName} · ${order.items.length} ítem(s) · ${totalText}`,
    subject,
    textBody,
    htmlBody,
  };
}

export function buildRegistrationNotificationMessage(
  user: { name: string; email: string; createdAt: string },
  daily: DailyAnalyticsSummary,
): FormattedNotificationPayload {
  const fecha = formatBoliviaTimestamp(user.createdAt);
  const subject = `Nuevo registro: ${user.name} — Rafa Store`;

  const textBody = [
    `NUEVO REGISTRO EN RAFA STORE`,
    `Nombre: ${user.name}`,
    `Correo: ${user.email}`,
    `Fecha: ${fecha}`,
    ``,
    `ANÁLISIS DEL DÍA (${daily.date}):`,
    `Personas únicas hoy: ${daily.uniqueVisitors} | Visitas: ${daily.pageViews} | Registros hoy: ${daily.registrations} | Compras hoy: ${daily.orders}`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#181615;background:#FAF8F5;padding:24px;border:1px solid #e5dfd5;border-radius:12px;">
      <h2 style="margin:0 0 8px;">Nuevo usuario registrado en Rafa Store</h2>
      <p style="margin:0 0 14px;color:#5C554E;font-size:13px;">Fecha (Bolivia): ${escapeHtml(fecha)}</p>
      <div style="background:#fff;padding:16px;border-radius:8px;border:1px solid #ece6dc;margin-bottom:14px;">
        <p style="margin:0 0 6px;"><strong>Nombre:</strong> ${escapeHtml(user.name)}</p>
        <p style="margin:0;"><strong>Correo:</strong> ${escapeHtml(user.email)}</p>
      </div>
      <p style="margin:0;font-size:12px;color:#5C554E;">
        Análisis (${escapeHtml(daily.date)}): ${daily.uniqueVisitors} personas hoy · ${daily.pageViews} visitas · ${daily.registrations} registros · ${daily.orders} compras.
      </p>
    </div>
  `.trim();

  return {
    eventType: 'register',
    title: `Registro: ${user.name}`,
    summary: `${user.email} · ${fecha}`,
    subject,
    textBody,
    htmlBody,
  };
}

export function buildVisitNotificationMessage(
  visit: {
    pagePath: string;
    referrer: string;
    deviceType: string;
    timestamp: string;
  },
  daily: DailyAnalyticsSummary,
): FormattedNotificationPayload {
  const fecha = formatBoliviaTimestamp(visit.timestamp);
  const subject = `Nueva visita #${daily.uniqueVisitors} hoy (${daily.date}) — Rafa Store`;

  const textBody = [
    `NUEVO VISITANTE EN RAFA STORE`,
    `Fecha: ${fecha}`,
    `Página: ${visit.pagePath}`,
    `Origen: ${visit.referrer}`,
    `Dispositivo: ${visit.deviceType}`,
    ``,
    `ANÁLISIS DEL DÍA (${daily.date}):`,
    `Personas únicas hoy: ${daily.uniqueVisitors}`,
    `Visitas totales hoy: ${daily.pageViews}`,
    `Registros hoy: ${daily.registrations}`,
    `Compras hoy: ${daily.orders} (${formatPrice(daily.revenueCents)})`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;color:#181615;background:#FAF8F5;padding:24px;border:1px solid #e5dfd5;border-radius:12px;">
      <h2 style="margin:0 0 8px;">Nuevo visitante en Rafa Store (#${daily.uniqueVisitors} hoy)</h2>
      <p style="margin:0 0 14px;color:#5C554E;font-size:13px;">${escapeHtml(fecha)} · ${escapeHtml(visit.deviceType)} · Origen: ${escapeHtml(visit.referrer)}</p>
      <div style="background:#fff;padding:16px;border-radius:8px;border:1px solid #ece6dc;">
        <p style="margin:0 0 6px;"><strong>Personas únicas hoy (${escapeHtml(daily.date)}):</strong> ${daily.uniqueVisitors}</p>
        <p style="margin:0 0 6px;"><strong>Visitas totales hoy:</strong> ${daily.pageViews}</p>
        <p style="margin:0 0 6px;"><strong>Registros hoy:</strong> ${daily.registrations}</p>
        <p style="margin:0;"><strong>Compras hoy:</strong> ${daily.orders} (${escapeHtml(formatPrice(daily.revenueCents))})</p>
      </div>
    </div>
  `.trim();

  return {
    eventType: 'visit',
    title: `Visita #${daily.uniqueVisitors} hoy`,
    summary: `${visit.deviceType} · Origen: ${visit.referrer} · ${daily.uniqueVisitors} personas hoy`,
    subject,
    textBody,
    htmlBody,
  };
}

export function buildDailyReportMessage(
  today: DailyAnalyticsSummary,
  recentDays: DailyAnalyticsSummary[],
): FormattedNotificationPayload {
  const subject = `Análisis diario Rafa Store (${today.date}): ${today.uniqueVisitors} personas hoy`;
  const historyLines = recentDays
    .slice(0, 7)
    .map(
      (d) =>
        `• ${d.date}: ${d.uniqueVisitors} personas (${d.pageViews} visitas) · ${d.registrations} reg · ${d.orders} compras (${formatPrice(
          d.revenueCents,
        )})`,
    )
    .join('\n');

  const textBody = [
    `ANÁLISIS DIARIO DE RAFA STORE (${today.date})`,
    `Personas que entraron hoy: ${today.uniqueVisitors}`,
    `Visitas totales hoy: ${today.pageViews}`,
    `Registros hoy: ${today.registrations}`,
    `Compras hoy: ${today.orders}`,
    `Ingresos hoy: ${formatPrice(today.revenueCents)}`,
    ``,
    `HISTORIAL RECIENTE:`,
    historyLines || 'Sin registros de días anteriores aún.',
  ].join('\n');

  const historyRowsHtml = recentDays
    .slice(0, 7)
    .map(
      (d) =>
        `<tr><td style="padding:6px 8px;border-bottom:1px solid #eee;">${escapeHtml(
          d.date,
        )}</td><td style="padding:6px 8px;border-bottom:1px solid #eee;">${
          d.uniqueVisitors
        }</td><td style="padding:6px 8px;border-bottom:1px solid #eee;">${
          d.pageViews
        }</td><td style="padding:6px 8px;border-bottom:1px solid #eee;">${
          d.registrations
        }</td><td style="padding:6px 8px;border-bottom:1px solid #eee;">${
          d.orders
        } (${escapeHtml(formatPrice(d.revenueCents))})</td></tr>`,
    )
    .join('');

  const htmlBody = `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;color:#181615;background:#FAF8F5;padding:24px;border:1px solid #e5dfd5;border-radius:12px;">
      <h2 style="margin:0 0 12px;">Análisis Diario — Rafa Store (${escapeHtml(today.date)})</h2>
      <div style="background:#fff;padding:16px;border-radius:8px;border:1px solid #ece6dc;margin-bottom:16px;">
        <p style="margin:0 0 6px;"><strong>Personas únicas hoy:</strong> ${today.uniqueVisitors}</p>
        <p style="margin:0 0 6px;"><strong>Visitas totales hoy:</strong> ${today.pageViews}</p>
        <p style="margin:0 0 6px;"><strong>Registros hoy:</strong> ${today.registrations}</p>
        <p style="margin:0;"><strong>Compras hoy:</strong> ${today.orders} · <strong>Total:</strong> ${escapeHtml(
          formatPrice(today.revenueCents),
        )}</p>
      </div>
      <table style="width:100%;border-collapse:collapse;background:#fff;font-size:12px;">
        <thead>
          <tr style="background:#F2EFE9;text-align:left;">
            <th style="padding:6px 8px;">Fecha</th>
            <th style="padding:6px 8px;">Personas</th>
            <th style="padding:6px 8px;">Visitas</th>
            <th style="padding:6px 8px;">Registros</th>
            <th style="padding:6px 8px;">Compras</th>
          </tr>
        </thead>
        <tbody>${historyRowsHtml}</tbody>
      </table>
    </div>
  `.trim();

  return {
    eventType: 'daily_report',
    title: `Reporte diario (${today.date})`,
    summary: `${today.uniqueVisitors} personas · ${today.pageViews} visitas · ${today.registrations} reg · ${today.orders} compras`,
    subject,
    textBody,
    htmlBody,
  };
}

async function sendEmailReal(
  targetEmail: string,
  payload: FormattedNotificationPayload,
): Promise<{ status: DeliveryChannelStatus; provider: string; error?: string }> {
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpUser && smtpPass) {
    const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
    const port = Number(process.env.SMTP_PORT) || 465;
    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        connectionTimeout: 4000,
        socketTimeout: 4000,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transporter.sendMail({
        from: process.env.EMAIL_FROM?.trim() || `"Rafa Store" <${smtpUser}>`,
        to: targetEmail,
        subject: payload.subject,
        text: payload.textBody,
        html: payload.htmlBody,
      });
      return { status: 'sent', provider: 'smtp' };
    } catch (err) {
      return { status: 'failed', provider: 'smtp', error: (err as Error).message };
    }
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(4000),
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM?.trim() || 'Rafa Store <onboarding@resend.dev>',
          to: [targetEmail],
          subject: payload.subject,
          text: payload.textBody,
          html: payload.htmlBody,
        }),
      });
      if (!resp.ok) {
        return { status: 'failed', provider: 'resend', error: `Resend HTTP ${resp.status}` };
      }
      return { status: 'sent', provider: 'resend' };
    } catch (err) {
      return { status: 'failed', provider: 'resend', error: (err as Error).message };
    }
  }

  const webhookUrl = isSafeWebhookUrl(process.env.NOTIFY_WEBHOOK_URL);
  if (webhookUrl) {
    try {
      const resp = await fetch(webhookUrl, {
        method: 'POST',
        signal: AbortSignal.timeout(4000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'email',
          to: targetEmail,
          eventType: payload.eventType,
          subject: payload.subject,
          text: payload.textBody,
        }),
      });
      if (!resp.ok) {
        return { status: 'failed', provider: 'webhook', error: `Webhook HTTP ${resp.status}` };
      }
      return { status: 'sent', provider: 'webhook' };
    } catch (err) {
      return { status: 'failed', provider: 'webhook', error: (err as Error).message };
    }
  }

  return { status: 'pending_config', provider: 'none' };
}

async function sendWhatsAppReal(
  targetPhone: string,
  payload: FormattedNotificationPayload,
): Promise<{ status: DeliveryChannelStatus; provider: string; error?: string }> {
  const digits = targetPhone.replace(/\D/g, '') || '59177394628';

  const metaToken = process.env.WHATSAPP_CLOUD_TOKEN?.trim();
  const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (metaToken && metaPhoneId) {
    try {
      const resp = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(metaPhoneId)}/messages`, {
        method: 'POST',
        signal: AbortSignal.timeout(4000),
        headers: {
          Authorization: `Bearer ${metaToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: digits,
          type: 'text',
          text: { body: payload.textBody },
        }),
      });
      if (!resp.ok) {
        return { status: 'failed', provider: 'meta_cloud', error: `WhatsApp Cloud HTTP ${resp.status}` };
      }
      return { status: 'sent', provider: 'meta_cloud' };
    } catch (err) {
      return { status: 'failed', provider: 'meta_cloud', error: (err as Error).message };
    }
  }

  const twSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (twSid && twToken && twFrom) {
    try {
      const auth = Buffer.from(`${twSid}:${twToken}`).toString('base64');
      const form = new URLSearchParams({
        From: twFrom.startsWith('whatsapp:') ? twFrom : `whatsapp:${twFrom}`,
        To: `whatsapp:+${digits}`,
        Body: payload.textBody,
      });
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twSid)}/Messages.json`,
        {
          method: 'POST',
          signal: AbortSignal.timeout(4000),
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
      );
      if (!resp.ok) {
        return { status: 'failed', provider: 'twilio', error: `Twilio HTTP ${resp.status}` };
      }
      return { status: 'sent', provider: 'twilio' };
    } catch (err) {
      return { status: 'failed', provider: 'twilio', error: (err as Error).message };
    }
  }

  const waWebhook = isSafeWebhookUrl(process.env.WHATSAPP_WEBHOOK_URL);
  if (waWebhook) {
    try {
      const resp = await fetch(waWebhook, {
        method: 'POST',
        signal: AbortSignal.timeout(4000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel: 'whatsapp',
          to: `+${digits}`,
          eventType: payload.eventType,
          message: payload.textBody,
        }),
      });
      if (!resp.ok) {
        return { status: 'failed', provider: 'webhook', error: `WA Webhook HTTP ${resp.status}` };
      }
      return { status: 'sent', provider: 'webhook' };
    } catch (err) {
      return { status: 'failed', provider: 'webhook', error: (err as Error).message };
    }
  }

  return { status: 'pending_config', provider: 'none' };
}

export async function dispatchMerchantNotification(
  payload: FormattedNotificationPayload,
): Promise<NotificationDispatchRecord> {
  const targetEmail = getMerchantEmail();
  const targetPhone = getMerchantPhone();

  const [emailRes, waRes] = await Promise.all([
    sendEmailReal(targetEmail, payload),
    sendWhatsAppReal(targetPhone, payload),
  ]);

  const errors = [emailRes.error, waRes.error].filter(Boolean);

  return {
    id: `ntf_${crypto.randomUUID()}`,
    eventType: payload.eventType,
    title: payload.title,
    summary: payload.summary,
    targetEmail,
    targetPhone,
    emailStatus: emailRes.status,
    whatsappStatus: waRes.status,
    emailProvider: emailRes.provider,
    whatsappProvider: waRes.provider,
    whatsappUrl: buildWhatsAppDirectUrl(targetPhone, payload.textBody),
    mailtoUrl: buildMailtoUrl(targetEmail, payload.subject, payload.textBody),
    createdAt: new Date().toISOString(),
    errorDetail: errors.length > 0 ? errors.join(' | ') : undefined,
  };
}
