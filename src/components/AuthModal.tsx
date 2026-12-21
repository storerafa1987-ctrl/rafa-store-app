import { useState, type FormEvent } from 'react';
import { Clock, LogOut, RefreshCw, ShieldCheck, X } from 'lucide-react';
import {
  cancelOrder,
  loginUser,
  logoutUser,
  refreshSession,
  registerUser,
  type AuthSessionState,
  type OrderRecord,
} from '../client/api';
import { BRAND_LOGO_URL, formatPrice } from '../shared/catalog';
import { SafeImage } from './SafeImage';

interface AuthModalProps {
  open: boolean;
  session: AuthSessionState | null;
  remainingSeconds: number | null;
  orders: OrderRecord[];
  onClose: () => void;
  onContinueAsGuest: () => void;
  onSessionChange: (session: AuthSessionState | null) => void;
  onOrdersRefresh: () => void;
}

export function AuthModal({
  open,
  session,
  remainingSeconds,
  orders,
  onClose,
  onContinueAsGuest,
  onSessionChange,
  onOrdersRefresh,
}: AuthModalProps) {
  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const nextSession =
        tab === 'login'
          ? await loginUser({ email, password })
          : await registerUser({ name, email, password });
      onSessionChange(nextSession);
      setPassword('');
      onOrdersRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setError(null);
    setBusy(true);
    try {
      const nextSession = await refreshSession();
      onSessionChange(nextSession);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    await logoutUser();
    onSessionChange(null);
    setBusy(false);
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      await cancelOrder(orderId);
      onOrdersRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181615]/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#181615]/15 bg-[#FAF8F5] p-6 shadow-2xl md:p-8">
        {/* Prominent X close button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar inicio de sesión"
          data-testid="auth-close-x"
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#181615]/15 bg-white text-[#181615] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {!session ? (
          <div>
            <div className="flex items-center gap-4">
              <SafeImage
                src={BRAND_LOGO_URL}
                alt="Rafa Store"
                className="h-20 w-20 shrink-0 rounded-2xl border border-[#A6824E]/35 bg-white object-contain p-1 shadow-sm"
              />
              <div>
                <h2 id="auth-modal-title" className="font-display text-2xl font-medium text-[#181615]">
                  Club Rafa Store
                </h2>
                <p className="text-xs text-[#5C554E]">
                  Accede a tu historial cifrado o explora libremente sin cuenta.
                </p>
              </div>
            </div>

            <div className="mt-6 flex rounded-full border border-[#181615]/12 bg-[#F2EFE9] p-1">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError(null);
                }}
                className={`flex-1 rounded-full py-2 text-xs font-medium cursor-pointer ${
                  tab === 'login' ? 'bg-[#181615] text-white' : 'text-[#5C554E]'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError(null);
                }}
                className={`flex-1 rounded-full py-2 text-xs font-medium cursor-pointer ${
                  tab === 'register' ? 'bg-[#181615] text-white' : 'text-[#5C554E]'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {tab === 'register' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs font-medium text-[#181615]">
                    Nombre completo
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Sofía Mendoza"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-sm text-[#181615] focus:border-[#A6824E] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#181615]">
                  Correo electrónico
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cliente@ejemplo.com"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-sm text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-[#181615]">
                  Contraseña (mín. 8 caracteres, letra y número)
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-sm text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
              </div>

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
                className="w-full rounded-full bg-[#181615] py-3 text-xs font-semibold text-white transition-colors hover:bg-[#2C2826] disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                {busy
                  ? 'Validando...'
                  : tab === 'login'
                    ? 'Entrar a mi cuenta'
                    : 'Registrarme con sesión segura'}
              </button>
            </form>

            {/* Explicit "Ahora no" guest bypass button requested by user */}
            <div className="mt-4 border-t border-[#181615]/10 pt-4 text-center">
              <button
                type="button"
                onClick={onContinueAsGuest}
                data-testid="auth-skip-guest"
                className="w-full rounded-full border border-[#181615]/20 bg-white py-3 text-xs font-medium text-[#181615] transition-colors hover:bg-[#F2EFE9] cursor-pointer min-h-[44px]"
              >
                Ahora no · Continuar como invitado
              </button>
              <p className="mt-2 text-[11px] text-[#5C554E]">
                Puedes explorar modelos 3D, guardar favoritos y comprar sin registrarte.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A6824E]">
                Sesión Verificada
              </p>
              <h2 id="auth-modal-title" className="mt-1 font-display text-3xl font-medium text-[#181615]">
                {session.user.name}
              </h2>
              <p className="text-xs text-[#5C554E]">{session.user.email}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#181615]/10 bg-white p-4">
              <div className="flex items-center gap-2.5 text-xs text-[#181615]">
                <Clock className="h-4 w-4 text-[#A6824E]" />
                <span>
                  Expiración automática en{' '}
                  <strong className="font-mono-tabular">
                    {remainingSeconds !== null
                      ? `${Math.floor(remainingSeconds / 60)}m ${remainingSeconds % 60}s`
                      : '--'}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#181615]/15 px-3 py-1.5 text-xs font-medium text-[#181615] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Renovar</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#7A283B] px-3 py-1.5 text-xs font-medium text-white hover:opacity-90 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" />
                  <span>Salir</span>
                </button>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-[#181615]">
                  Tus Pedidos (Aislados por RLS & AES-256-GCM)
                </h3>
                <ShieldCheck className="h-4 w-4 text-[#A6824E]" />
              </div>

              {orders.length === 0 ? (
                <p className="mt-3 rounded-xl border border-[#181615]/10 bg-[#F2EFE9]/60 p-4 text-xs text-[#5C554E]">
                  Aún no has realizado pedidos en esta sesión.
                </p>
              ) : (
                <ul className="mt-3 space-y-3">
                  {orders.map((order) => (
                    <li
                      key={order.id}
                      className="rounded-xl border border-[#181615]/10 bg-white p-4 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tabular font-semibold text-[#181615]">
                          {order.orderCode}
                        </span>
                        <span className="font-mono-tabular font-semibold text-[#181615]">
                          {formatPrice(order.totalCents)}
                        </span>
                      </div>
                      <p className="mt-1 text-[#5C554E]">
                        Envío cifrado: {order.shipping.shippingAddress}
                      </p>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[#5C554E]">
                        <span>Estado: {order.status === 'cancelled' ? 'Cancelado' : 'Confirmado'}</span>
                        {order.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id)}
                            className="text-[#7A283B] underline hover:no-underline cursor-pointer"
                          >
                            Cancelar pedido
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
