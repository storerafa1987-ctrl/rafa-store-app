import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { fetchHealth, type HealthReport } from '../client/api';

interface SecurityModalProps {
  open: boolean;
  onClose: () => void;
}

export function SecurityModal({ open, onClose }: SecurityModalProps) {
  const [health, setHealth] = useState<HealthReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    fetchHealth()
      .then((res) => {
        setHealth(res);
        setError(null);
      })
      .catch((err) => setError((err as Error).message));
  }, [open]);

  if (!open) return null;

  const safeguards = [
    {
      title: 'Rate Limiting & IP Limiting',
      detail: health
        ? `Ventana deslizante activa (${health.limiterStats.maxRequests} req / ${Math.round(
            health.limiterStats.windowMs / 1000,
          )}s por IP) y bloqueo automático tras ${health.limiterStats.maxAuthFailures} intentos fallidos.`
        : 'Control de tráfico por IP con cabeceras RateLimit y bloqueo temporal ante abuso.',
    },
    {
      title: 'Cifrado AES-256-GCM & Scrypt',
      detail:
        'Direcciones, teléfonos y notas de envío se cifran en reposo con AES-256-GCM (IV aleatorio + tag de autenticación). Las contraseñas utilizan scrypt con sal única por usuario.',
    },
    {
      title: 'Row-Level Security (RLS)',
      detail:
        'Cada pedido y lista de favoritos valida estrictamente el principalId del propietario en el servidor y cuenta con migración SQL lista para Supabase PostgreSQL.',
    },
    {
      title: 'Validación & Input Sanity en Servidor',
      detail:
        'Saneamiento contra etiquetas HTML/XSS, bloqueo de polución de prototipos (__proto__), y cálculo autoritativo de precios en el backend.',
    },
    {
      title: 'Sesiones con Expiración & CORS Estricto',
      detail: health
        ? `Tokens HMAC-SHA256 con TTL de ${health.security.sessionTtlSeconds}s, revocación inmediata al salir y política CORS por lista blanca (sin comodín *).`
        : 'Tokens firmados con expiración automática y política CORS por lista blanca.',
    },
    {
      title: 'Variables .env para Vercel, Supabase y GitHub',
      detail:
        'Cero secretos incrustados en el código cliente. Todas las llaves residen en process.env y se documentan en .env.example.',
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181615]/60 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#181615]/15 bg-[#FAF8F5] p-6 shadow-2xl md:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar panel de seguridad"
          className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#181615]/15 bg-white text-[#181615] hover:bg-[#F2EFE9] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3">
          <ShieldCheck className="h-6 w-6 text-[#A6824E]" />
          <div>
            <h2 id="security-modal-title" className="font-display text-3xl font-medium text-[#181615]">
              Arquitectura de Seguridad
            </h2>
            <p className="text-xs text-[#5C554E]">
              Protecciones activas verificadas en tiempo real desde el servidor Express.
            </p>
          </div>
        </div>

        {error && (
          <p className="mt-4 rounded-xl bg-[#7A283B]/10 px-4 py-2 text-xs text-[#7A283B]">{error}</p>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          {safeguards.map((item) => (
            <div
              key={item.title}
              className="rounded-xl border border-[#181615]/10 bg-white p-4"
            >
              <h3 className="text-sm font-semibold text-[#181615]">{item.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C554E]">{item.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
