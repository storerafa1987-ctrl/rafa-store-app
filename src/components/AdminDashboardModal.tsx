import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Clock,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import {
  fetchAdminAnalytics,
  fetchAdminStatus,
  getMemoryAdminToken,
  loginAdmin,
  sendDailyReportNow,
  setMemoryAdminToken,
  setupAdminPassword,
  type AdminAnalyticsData,
  type AdminAuthStatus,
} from '../client/api';
import { BRAND_LOGO_URL, formatPrice } from '../shared/catalog';
import { SafeImage } from './SafeImage';

interface AdminDashboardModalProps {
  open: boolean;
  onClose: () => void;
  onNotifyToast: (msg: string) => void;
}

type AdminTab = 'daily' | 'orders' | 'visitors' | 'dispatches';

function isSafeExternalActionUrl(url: string | undefined, expectedPrefix: 'https://wa.me/' | 'mailto:'): boolean {
  if (!url || typeof url !== 'string') return false;
  return url.startsWith(expectedPrefix);
}

function formatShortTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('es-BO', {
      timeZone: 'America/La_Paz',
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminDashboardModal({ open, onClose, onNotifyToast }: AdminDashboardModalProps) {
  const [status, setStatus] = useState<AdminAuthStatus | null>(null);
  const [isAdminAuthed, setIsAdminAuthed] = useState(() => Boolean(getMemoryAdminToken()));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [analytics, setAnalytics] = useState<AdminAnalyticsData | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('daily');
  const [sendingReport, setSendingReport] = useState(false);

  const loadAnalytics = useCallback(async () => {
    try {
      const data = await fetchAdminAnalytics();
      setAnalytics(data);
      setIsAdminAuthed(true);
      setError(null);
    } catch (err) {
      setMemoryAdminToken(null);
      setIsAdminAuthed(false);
      setAnalytics(null);
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setError(null);
    fetchAdminStatus()
      .then((res) => {
        setStatus(res);
        if (getMemoryAdminToken()) {
          void loadAnalytics();
        }
      })
      .catch((err) => setError((err as Error).message));
  }, [open, loadAnalytics]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const maxDailyVisitors = useMemo(() => {
    if (!analytics?.recentDays.length) return 1;
    return Math.max(1, ...analytics.recentDays.map((d) => d.uniqueVisitors));
  }, [analytics]);

  if (!open) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (status?.source === 'unclaimed' && password !== confirmPassword) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setBusy(true);
    try {
      if (status?.source === 'unclaimed') {
        await setupAdminPassword(password);
        onNotifyToast('Clave de propietario configurada de forma segura');
      } else {
        await loginAdmin(password);
      }
      setPassword('');
      setConfirmPassword('');
      const refreshedStatus = await fetchAdminStatus();
      setStatus(refreshedStatus);
      await loadAnalytics();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSendDailyReport = async () => {
    setSendingReport(true);
    setError(null);
    try {
      const res = await sendDailyReportNow();
      setAnalytics(res.snapshot);
      const sentDirect =
        res.dispatch.emailStatus === 'sent' || res.dispatch.whatsappStatus === 'sent';
      onNotifyToast(
        sentDirect
          ? 'Reporte diario enviado a tu correo y WhatsApp'
          : 'Reporte diario generado con enlaces directos de envío',
      );
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSendingReport(false);
    }
  };

  const handleAdminLogout = () => {
    setMemoryAdminToken(null);
    setIsAdminAuthed(false);
    setAnalytics(null);
    setPassword('');
  };

  const latestReportDispatch = analytics?.notifications.find((n) => n.eventType === 'daily_report');
  const defaultWaText = analytics
    ? `Análisis diario Rafa Store (${analytics.today.date}): ${analytics.today.uniqueVisitors} personas hoy, ${analytics.today.pageViews} visitas totales, ${analytics.today.registrations} registros, ${analytics.today.orders} compras (${formatPrice(
        analytics.today.revenueCents,
      )}).`
    : 'Análisis diario Rafa Store';
  const fallbackWaUrl = `https://wa.me/59177394628?text=${encodeURIComponent(defaultWaText)}`;
  const fallbackMailUrl = `mailto:${encodeURIComponent(
    analytics?.channels.targetEmail || 'store.rafa.1987@gmail.com',
  )}?subject=${encodeURIComponent('Análisis diario Rafa Store')}&body=${encodeURIComponent(defaultWaText)}`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181615]/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#181615]/15 bg-[#FAF8F5] p-6 shadow-2xl md:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de tienda"
          data-testid="admin-panel-close-x"
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#181615]/15 bg-white text-[#181615] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {!isAdminAuthed ? (
          <div className="mx-auto max-w-md py-4">
            <div className="flex items-center gap-4">
              <SafeImage
                src={BRAND_LOGO_URL}
                alt="Rafa Store"
                className="h-16 w-16 shrink-0 rounded-2xl border border-[#A6824E]/35 bg-white object-contain p-1 shadow-sm"
              />
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A6824E]">
                  Panel del Propietario
                </p>
                <h2 id="admin-panel-title" className="font-display text-2xl font-medium text-[#181615]">
                  Analíticas & Alertas
                </h2>
                <p className="text-xs text-[#5C554E]">
                  {status?.adminEmail || 'store.rafa.1987@gmail.com'} · +591 77394628
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-[#181615]/10 bg-white p-4 text-xs text-[#5C554E]">
              {status?.source === 'unclaimed' ? (
                <p>
                  <strong className="text-[#181615]">Configuración inicial:</strong> crea tu contraseña
                  maestra para proteger el panel de compras, registros y analíticas diarias de visitas.
                </p>
              ) : (
                <p>
                  <strong className="text-[#181615]">Acceso privado:</strong> ingresa tu contraseña de
                  propietario para consultar compras, registros, visitas diarias y estado de envíos.
                </p>
              )}
            </div>

            <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-[#181615]">
                  {status?.source === 'unclaimed'
                    ? 'Nueva contraseña de propietario (mín. 8 caracteres, letra y número)'
                    : 'Contraseña de propietario'}
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  minLength={status?.source === 'unclaimed' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-sm text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
              </div>

              {status?.source === 'unclaimed' && (
                <div>
                  <label htmlFor="admin-password-confirm" className="block text-xs font-medium text-[#181615]">
                    Confirmar contraseña
                  </label>
                  <input
                    id="admin-password-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-sm text-[#181615] focus:border-[#A6824E] focus:outline-none"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#7A283B]/30 bg-[#7A283B]/10 px-3.5 py-2.5 text-xs text-[#7A283B]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#181615] py-3 text-xs font-semibold text-white transition-colors hover:bg-[#2C2826] disabled:opacity-60 cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-[#D8B982]" />
                <span>
                  {busy
                    ? 'Verificando...'
                    : status?.source === 'unclaimed'
                      ? 'Activar panel de tienda'
                      : 'Entrar al panel'}
                </span>
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-4 border-b border-[#181615]/10 pb-5 pr-12 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A6824E]">
                  Centro de Control · Rafa Store
                </p>
                <h2 id="admin-panel-title" className="mt-1 font-display text-3xl font-medium text-[#181615]">
                  Analíticas Diarias & Notificaciones
                </h2>
                <p className="mt-1 text-xs text-[#5C554E]">
                  Destinos activos: <strong>{analytics?.channels.targetEmail || 'store.rafa.1987@gmail.com'}</strong> ·{' '}
                  <strong>{analytics?.channels.targetPhone || '+59177394628'}</strong>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadAnalytics()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#181615]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#181615] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Actualizar</span>
                </button>
                <button
                  type="button"
                  onClick={handleSendDailyReport}
                  disabled={sendingReport}
                  data-testid="send-daily-report-btn"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#7A283B] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{sendingReport ? 'Enviando...' : 'Enviar análisis del día'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleAdminLogout}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#181615]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#5C554E] hover:text-[#181615] cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Salir</span>
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="rounded-xl bg-[#7A283B]/10 px-4 py-2.5 text-xs text-[#7A283B]">
                {error}
              </div>
            )}

            {/* KPI Summary Row */}
            {analytics && (
              <>
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <div className="rounded-2xl border border-[#181615]/10 bg-white p-4">
                    <div className="flex items-center justify-between text-xs text-[#5C554E]">
                      <span>Personas hoy</span>
                      <Users className="h-4 w-4 text-[#A6824E]" />
                    </div>
                    <p
                      data-testid="kpi-visitors-today"
                      className="mt-2 font-mono-tabular text-3xl font-semibold text-[#181615]"
                    >
                      {analytics.today.uniqueVisitors}
                    </p>
                    <p className="mt-1 text-[11px] text-[#5C554E]">
                      {analytics.today.pageViews} {analytics.today.pageViews === 1 ? 'carga' : 'cargas'} de página hoy
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#181615]/10 bg-white p-4">
                    <div className="flex items-center justify-between text-xs text-[#5C554E]">
                      <span>Registros hoy</span>
                      <CheckCircle2 className="h-4 w-4 text-[#A6824E]" />
                    </div>
                    <p
                      data-testid="kpi-registrations-today"
                      className="mt-2 font-mono-tabular text-3xl font-semibold text-[#181615]"
                    >
                      {analytics.today.registrations}
                    </p>
                    <p className="mt-1 text-[11px] text-[#5C554E]">
                      Total acumulado: {analytics.totals.registrations}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#181615]/10 bg-white p-4">
                    <div className="flex items-center justify-between text-xs text-[#5C554E]">
                      <span>Compras hoy</span>
                      <ShoppingBag className="h-4 w-4 text-[#7A283B]" />
                    </div>
                    <p
                      data-testid="kpi-orders-today"
                      className="mt-2 font-mono-tabular text-3xl font-semibold text-[#181615]"
                    >
                      {analytics.today.orders}
                    </p>
                    <p className="mt-1 text-[11px] text-[#5C554E]">
                      Total acumulado: {analytics.totals.orders}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#181615]/10 bg-white p-4">
                    <div className="flex items-center justify-between text-xs text-[#5C554E]">
                      <span>Ingresos hoy</span>
                      <BarChart3 className="h-4 w-4 text-[#7A283B]" />
                    </div>
                    <p className="mt-2 font-mono-tabular text-3xl font-semibold text-[#181615]">
                      {formatPrice(analytics.today.revenueCents)}
                    </p>
                    <p className="mt-1 text-[11px] text-[#5C554E]">
                      Total histórico: {formatPrice(analytics.totals.revenueCents)}
                    </p>
                  </div>
                </div>

                {/* Delivery Channels & Quick Send Strip */}
                <div className="flex flex-col gap-3 rounded-2xl border border-[#181615]/10 bg-[#F2EFE9]/80 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 font-medium text-[#181615]">
                        <Mail className="h-3.5 w-3.5 text-[#A6824E]" />
                        {analytics.channels.targetEmail}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            analytics.channels.emailConfigured
                              ? 'bg-[#181615] text-white'
                              : 'border border-[#A6824E]/40 bg-white text-[#5C554E]'
                          }`}
                        >
                          {analytics.channels.emailConfigured
                            ? `Automático (${analytics.channels.emailProvider})`
                            : 'Envío manual / falta SMTP en Secrets'}
                        </span>
                      </span>

                      <span className="inline-flex items-center gap-1.5 font-medium text-[#181615]">
                        <MessageCircle className="h-3.5 w-3.5 text-[#7A283B]" />
                        {analytics.channels.targetPhone}
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            analytics.channels.whatsappConfigured
                              ? 'bg-[#181615] text-white'
                              : 'border border-[#A6824E]/40 bg-white text-[#5C554E]'
                          }`}
                        >
                          {analytics.channels.whatsappConfigured
                            ? `Automático (${analytics.channels.whatsappProvider})`
                            : 'WhatsApp directo / falta API en Secrets'}
                        </span>
                      </span>
                    </div>
                    {(!analytics.channels.emailConfigured || !analytics.channels.whatsappConfigured) && (
                      <p className="text-[11px] text-[#5C554E]">
                        Para envíos 100% automáticos en segundo plano, configura tus credenciales (SMTP de Gmail y WhatsApp Cloud o Twilio) en Settings → Secrets. Mientras tanto, puedes enviar cada resumen al instante con los botones directos.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <a
                      href={
                        isSafeExternalActionUrl(latestReportDispatch?.whatsappUrl, 'https://wa.me/')
                          ? latestReportDispatch!.whatsappUrl
                          : fallbackWaUrl
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#181615] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#2C2826]"
                    >
                      <MessageCircle className="h-3.5 w-3.5 text-[#D8B982]" />
                      <span>Enviar por WhatsApp</span>
                    </a>
                    <a
                      href={
                        isSafeExternalActionUrl(latestReportDispatch?.mailtoUrl, 'mailto:')
                          ? latestReportDispatch!.mailtoUrl
                          : fallbackMailUrl
                      }
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#181615]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#181615] hover:bg-[#FAF8F5]"
                    >
                      <Mail className="h-3.5 w-3.5 text-[#A6824E]" />
                      <span>Abrir correo</span>
                    </a>
                  </div>
                </div>

                {/* Inner Navigation Tabs */}
                <div
                  role="tablist"
                  aria-label="Secciones de analíticas"
                  className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-[#181615]/12 bg-[#F2EFE9] p-1"
                >
                  {(
                    [
                      { id: 'daily', label: 'Tráfico por Día' },
                      { id: 'orders', label: `Compras (${analytics.orders.length})` },
                      {
                        id: 'visitors',
                        label: `Visitas & Registros (${analytics.recentVisits.length})`,
                      },
                      { id: 'dispatches', label: `Envíos (${analytics.notifications.length})` },
                    ] as Array<{ id: AdminTab; label: string }>
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === t.id}
                      onClick={() => setActiveTab(t.id)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        activeTab === t.id
                          ? 'bg-[#181615] text-white'
                          : 'text-[#5C554E] hover:text-[#181615]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* Tab Content */}
                {activeTab === 'daily' && (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#181615]/10 bg-white p-5">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#181615]">
                        Personas únicas que entran al día (Hora Bolivia)
                      </h3>
                      <div className="mt-4 space-y-3">
                        {analytics.recentDays.map((day) => {
                          const widthPct = Math.max(
                            6,
                            Math.round((day.uniqueVisitors / maxDailyVisitors) * 100),
                          );
                          return (
                            <div key={day.date} className="grid grid-cols-12 items-center gap-3 text-xs">
                              <span className="col-span-3 font-mono-tabular font-medium text-[#181615] sm:col-span-2">
                                {day.date}
                              </span>
                              <div className="col-span-5 sm:col-span-6">
                                <div className="h-3 overflow-hidden rounded-full bg-[#F2EFE9]">
                                  <div
                                    className="h-full rounded-full bg-[#7A283B] transition-all"
                                    style={{ width: `${day.uniqueVisitors === 0 ? 0 : widthPct}%` }}
                                  />
                                </div>
                              </div>
                              <div className="col-span-4 text-right font-mono-tabular text-[#5C554E]">
                                <strong className="text-[#181615]">{day.uniqueVisitors}</strong> pers ·{' '}
                                {day.orders} comp · {formatPrice(day.revenueCents)}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'orders' && (
                  <div className="space-y-3">
                    {analytics.orders.length === 0 ? (
                      <p className="rounded-2xl border border-[#181615]/10 bg-white p-6 text-center text-xs text-[#5C554E]">
                        Aún no hay compras registradas en la sesión actual.
                      </p>
                    ) : (
                      analytics.orders.map((order) => {
                        const waOrderBody = `Pedido ${order.orderCode} - ${order.shipping.customerName} (${order.shipping.phone}) - Total: ${formatPrice(
                          order.totalCents,
                        )} - Dirección: ${order.shipping.shippingAddress}`;
                        const waOrderUrl = `https://wa.me/59177394628?text=${encodeURIComponent(waOrderBody)}`;
                        return (
                          <div
                            key={order.id}
                            className="rounded-2xl border border-[#181615]/10 bg-white p-4 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#181615]/10 pb-2.5">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-tabular font-semibold text-[#181615]">
                                  {order.orderCode}
                                </span>
                                <span className="text-[#5C554E]">{formatShortTime(order.createdAt)}</span>
                              </div>
                              <span className="font-mono-tabular text-sm font-semibold text-[#7A283B]">
                                {formatPrice(order.totalCents)}
                              </span>
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                              <div className="space-y-1 text-[#5C554E]">
                                <p>
                                  <strong className="text-[#181615]">Cliente:</strong>{' '}
                                  {order.shipping.customerName}
                                </p>
                                <p>
                                  <strong className="text-[#181615]">Correo:</strong>{' '}
                                  {order.shipping.customerEmail}
                                </p>
                                <p>
                                  <strong className="text-[#181615]">Teléfono:</strong> {order.shipping.phone}
                                </p>
                                <p>
                                  <strong className="text-[#181615]">Dirección:</strong>{' '}
                                  {order.shipping.shippingAddress}
                                </p>
                                {order.shipping.notes && (
                                  <p>
                                    <strong className="text-[#181615]">Notas:</strong> {order.shipping.notes}
                                  </p>
                                )}
                              </div>
                              <div className="space-y-1">
                                <p className="font-semibold text-[#181615]">Artículos:</p>
                                <ul className="space-y-1 text-[#5C554E]">
                                  {order.items.map((it, idx) => (
                                    <li key={`${order.id}-${it.productId}-${idx}`}>
                                      {it.quantity}× {it.name}
                                      {it.selectedColor ? ` (${it.selectedColor})` : ''} —{' '}
                                      {formatPrice(it.unitPriceCents * it.quantity)}
                                    </li>
                                  ))}
                                </ul>
                                <div className="pt-2">
                                  <a
                                    href={waOrderUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 rounded-full border border-[#181615]/15 px-3 py-1 text-[11px] font-medium text-[#181615] hover:bg-[#F2EFE9]"
                                  >
                                    <MessageCircle className="h-3 w-3 text-[#7A283B]" />
                                    <span>Reenviar a +591 77394628</span>
                                  </a>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}

                {activeTab === 'visitors' && (
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    <div className="rounded-2xl border border-[#181615]/10 bg-white p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#181615]">
                        Registros recientes ({analytics.recentRegistrations.length})
                      </h3>
                      {analytics.recentRegistrations.length === 0 ? (
                        <p className="mt-4 text-xs text-[#5C554E]">
                          Sin usuarios registrados todavía.
                        </p>
                      ) : (
                        <ul className="mt-3 divide-y divide-[#181615]/10 text-xs">
                          {analytics.recentRegistrations.map((u) => (
                            <li key={u.id} className="flex items-center justify-between py-2.5">
                              <div>
                                <p className="font-medium text-[#181615]">{u.name}</p>
                                <p className="text-[#5C554E]">{u.email}</p>
                              </div>
                              <span className="font-mono-tabular text-[11px] text-[#5C554E]">
                                {formatShortTime(u.createdAt)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-2xl border border-[#181615]/10 bg-white p-4">
                      <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#181615]">
                        Visitas recientes ({analytics.recentVisits.length})
                      </h3>
                      {analytics.recentVisits.length === 0 ? (
                        <p className="mt-4 text-xs text-[#5C554E]">Sin visitas registradas todavía.</p>
                      ) : (
                        <ul className="mt-3 divide-y divide-[#181615]/10 text-xs">
                          {analytics.recentVisits.slice(0, 20).map((v) => (
                            <li key={v.id} className="flex items-center justify-between gap-2 py-2.5">
                              <div className="min-w-0">
                                <p className="truncate font-medium text-[#181615]">
                                  {v.deviceType} · {v.pagePath}
                                  {v.isUniqueToday && (
                                    <span className="ml-2 rounded-full bg-[#A6824E]/15 px-2 py-0.5 text-[10px] font-semibold text-[#A6824E]">
                                      Nueva hoy
                                    </span>
                                  )}
                                </p>
                                <p className="truncate text-[#5C554E]">Origen: {v.referrer}</p>
                              </div>
                              <span className="font-mono-tabular shrink-0 text-[11px] text-[#5C554E]">
                                {formatShortTime(v.timestamp)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}

                {activeTab === 'dispatches' && (
                  <div className="space-y-3">
                    {analytics.notifications.length === 0 ? (
                      <p className="rounded-2xl border border-[#181615]/10 bg-white p-6 text-center text-xs text-[#5C554E]">
                        Aún no hay envíos registrados.
                      </p>
                    ) : (
                      analytics.notifications.map((ntf) => (
                        <div
                          key={ntf.id}
                          className="flex flex-col gap-3 rounded-2xl border border-[#181615]/10 bg-white p-4 text-xs md:flex-row md:items-center md:justify-between"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-[#181615]">{ntf.title}</span>
                              <span className="inline-flex items-center gap-1 text-[11px] text-[#5C554E]">
                                <Clock className="h-3 w-3" />
                                {formatShortTime(ntf.createdAt)}
                              </span>
                            </div>
                            <p className="text-[#5C554E]">{ntf.summary}</p>
                            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
                              <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-[#181615]">
                                Correo ({ntf.targetEmail}):{' '}
                                {ntf.emailStatus === 'sent'
                                  ? 'Enviado'
                                  : ntf.emailStatus === 'failed'
                                    ? 'Error'
                                    : 'En cola'}
                              </span>
                              <span className="rounded-full bg-[#F2EFE9] px-2.5 py-0.5 text-[#181615]">
                                WhatsApp ({ntf.targetPhone}):{' '}
                                {ntf.whatsappStatus === 'sent'
                                  ? 'Enviado'
                                  : ntf.whatsappStatus === 'failed'
                                    ? 'Error'
                                    : 'En cola'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {isSafeExternalActionUrl(ntf.whatsappUrl, 'https://wa.me/') && (
                              <a
                                href={ntf.whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-full bg-[#181615] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#2C2826]"
                              >
                                <MessageCircle className="h-3 w-3 text-[#D8B982]" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                            {isSafeExternalActionUrl(ntf.mailtoUrl, 'mailto:') && (
                              <a
                                href={ntf.mailtoUrl}
                                className="inline-flex items-center gap-1 rounded-full border border-[#181615]/15 px-3 py-1.5 text-[11px] font-medium text-[#181615] hover:bg-[#F2EFE9]"
                              >
                                <Mail className="h-3 w-3 text-[#A6824E]" />
                                <span>Correo</span>
                              </a>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
