import { Share2, ShoppingBag, User } from 'lucide-react';
import { BRAND_LOGO_URL } from '../shared/catalog';
import type { AuthSessionState } from '../client/api';
import { SafeImage } from './SafeImage';

interface NavbarProps {
  cartCount: number;
  session: AuthSessionState | null;
  remainingSeconds: number | null;
  isGuestMode: boolean;
  onOpenCart: () => void;
  onOpenAuth: () => void;
  onOpenSecurity: () => void;
  onOpenAdmin: () => void;
  onShare: () => void;
}

function formatMMSS(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function Navbar({
  cartCount,
  session,
  remainingSeconds,
  isGuestMode,
  onOpenCart,
  onOpenAuth,
  onOpenSecurity,
  onOpenAdmin,
  onShare,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#181615]/10 bg-[#FAF8F5]/95">
      <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-2 px-4 py-3 sm:gap-4 md:gap-8 md:px-10 md:py-3.5">
        {/* Zone 1: Single-line Brand */}
        <a
          href="#inicio"
          className="flex items-center gap-2 sm:gap-3 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#A6824E]"
        >
          <SafeImage
            src={BRAND_LOGO_URL}
            alt="Rafa Store"
            className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl border border-[#A6824E]/40 bg-white object-contain p-0.5 shadow-sm"
            fallbackLabel="RS"
          />
          <span className="font-display text-lg sm:text-2xl font-semibold tracking-tight text-[#181615]">
            Rafa Store
          </span>
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-8 text-sm font-medium text-[#5C554E]"
        >
          <a
            href="#coleccion"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#181615] hover:underline underline-offset-4"
          >
            Colección
          </a>
          <a
            href="#galeria-espacial"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#181615] hover:underline underline-offset-4"
          >
            Galería 3D
          </a>
          <a
            href="#lookbook"
            className="whitespace-nowrap shrink-0 transition-colors hover:text-[#181615] hover:underline underline-offset-4"
          >
            Lookbook
          </a>
          <button
            type="button"
            onClick={onOpenSecurity}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#181615] hover:underline underline-offset-4"
          >
            Seguridad
          </button>
          <button
            type="button"
            onClick={onOpenAdmin}
            data-testid="navbar-admin-btn"
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#181615] hover:underline underline-offset-4"
          >
            Analíticas
          </button>
        </nav>

        {/* Zone 3: Primary actions */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onShare}
            data-testid="navbar-share-btn"
            className="hidden md:inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border border-[#181615]/15 bg-white px-3.5 py-2 text-xs font-medium text-[#181615] transition-colors hover:border-[#A6824E] hover:bg-[#F2EFE9] cursor-pointer min-h-[40px]"
          >
            <Share2 className="h-3.5 w-3.5 text-[#A6824E]" />
            <span>Compartir</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-full border border-[#181615]/15 bg-white px-3 py-2 sm:px-4 text-xs font-medium text-[#181615] transition-colors hover:border-[#181615]/40 hover:bg-[#F2EFE9] cursor-pointer min-h-[40px]"
          >
            <User className="h-3.5 w-3.5 text-[#A6824E]" />
            {session ? (
              <span className="flex items-center gap-1.5">
                <span className="max-w-[72px] sm:max-w-[96px] truncate">{session.user.name.split(' ')[0]}</span>
                {remainingSeconds !== null && (
                  <span className="hidden sm:inline font-mono-tabular text-[11px] text-[#5C554E]">
                    {formatMMSS(remainingSeconds)}
                  </span>
                )}
              </span>
            ) : isGuestMode ? (
              <span>Invitado</span>
            ) : (
              <span>Mi Cuenta</span>
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            aria-label={`Abrir bolsa de compras (${cartCount} artículos)`}
            className="inline-flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 rounded-full bg-[#181615] px-3 py-2 sm:px-4 text-xs font-medium text-[#FAF8F5] transition-colors hover:bg-[#2C2826] cursor-pointer min-h-[40px]"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[#D8B982]" />
            <span className="hidden sm:inline">Bolsa</span>
            <span className="font-mono-tabular inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#A6824E] px-1.5 text-[11px] font-semibold text-white">
              {cartCount}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
