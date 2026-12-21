import { useCallback, useEffect, useMemo, useState } from 'react';
import Lenis from 'lenis';
import { ArrowRight, ChevronDown, ChevronUp, RotateCw, Share2 } from 'lucide-react';
import {
  ensureGuestSession,
  fetchOrders,
  fetchProducts,
  fetchWishlist,
  setMemoryAuthToken,
  toggleWishlistApi,
  trackPageVisit,
  type AuthSessionState,
  type OrderRecord,
} from './client/api';
import { shareStoreLink } from './client/share';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { AuthModal } from './components/AuthModal';
import { CartDrawer, type CartLine } from './components/CartDrawer';
import { CollectionSection } from './components/CollectionSection';
import { DynamicBackdrop } from './components/DynamicBackdrop';
import { LensGallery3D } from './components/LensGallery3D';
import { Navbar } from './components/Navbar';
import { Product3DModal } from './components/Product3DModal';
import { Product3DViewport } from './components/Product3DViewport';
import { SafeImage } from './components/SafeImage';
import { SecurityModal } from './components/SecurityModal';
import {
  BRAND_LOGO_URL,
  formatProductPrice,
  HERO_PRODUCTS,
  PRODUCT_MAP,
  PRODUCTS,
  type ProductItem,
} from './shared/catalog';

export default function App() {
  const [products, setProducts] = useState<ProductItem[]>(PRODUCTS);
  const [heroProductIndex, setHeroProductIndex] = useState(0);
  const [heroOpen3D, setHeroOpen3D] = useState(true);
  const [heroDockCollapsed, setHeroDockCollapsed] = useState(false);

  const [inspectedProduct, setInspectedProduct] = useState<ProductItem | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [cartItems, setCartItems] = useState<CartLine[]>([]);

  const [authOpen, setAuthOpen] = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  const [session, setSession] = useState<AuthSessionState | null>(null);
  const [isGuestMode, setIsGuestMode] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [wishlistIds, setWishlistIds] = useState<string[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const heroShowcaseProducts = useMemo(() => {
    const custom3D = products.filter((p) => p.hasCustom3D);
    return custom3D.length > 0 ? custom3D : HERO_PRODUCTS;
  }, [products]);

  const activeHeroProduct =
    heroShowcaseProducts[heroProductIndex] || heroShowcaseProducts[0] || PRODUCTS[0];

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
  }, []);

  useEffect(() => {
    if (!toastMsg) return;
    const t = window.setTimeout(() => setToastMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [toastMsg]);

  // Smooth scroll with Lenis (respects prefers-reduced-motion)
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
    });
    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);
    return () => {
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  // Load authoritative product catalog from Express API
  useEffect(() => {
    fetchProducts()
      .then((list) => {
        if (list.length > 0) setProducts(list);
      })
      .catch(() => {
        // Fallback to bundled catalog if offline
      });
  }, []);

  // Track daily unique visitor & page view once per browser mount
  useEffect(() => {
    try {
      const storageKey = 'rafa_visitor_id';
      let visitorId = window.localStorage.getItem(storageKey);
      if (!visitorId) {
        visitorId =
          typeof window.crypto?.randomUUID === 'function'
            ? window.crypto.randomUUID()
            : `vis_${Math.random().toString(36).slice(2)}${Date.now()}`;
        window.localStorage.setItem(storageKey, visitorId);
      }

      const sessionPingKey = 'rafa_visit_pinged';
      if (window.sessionStorage.getItem(sessionPingKey)) {
        return;
      }
      window.sessionStorage.setItem(sessionPingKey, '1');

      const deviceType = window.innerWidth < 768 ? 'Móvil' : 'Escritorio';
      void trackPageVisit({
        visitorId,
        pagePath: window.location.pathname || '/',
        referrer: document.referrer || 'Directo',
        deviceType,
      }).catch(() => {
        // Ignore analytics failure silently on client
      });
    } catch {
      // Ignore storage-restricted environments
    }
  }, []);

  // Live session expiration countdown
  useEffect(() => {
    if (!session) {
      setRemainingSeconds(null);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.floor((session.expiresAt - Date.now()) / 1000));
      setRemainingSeconds(rem);
      if (rem === 0) {
        setMemoryAuthToken(null);
        setSession(null);
        showToast('Tu sesión expiró por seguridad. Puedes renovarla o continuar como invitado.');
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [session, showToast]);

  const loadOrders = useCallback(() => {
    fetchOrders()
      .then(setOrders)
      .catch(() => {});
  }, []);

  const loadWishlist = useCallback(() => {
    fetchWishlist()
      .then(setWishlistIds)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (session || isGuestMode) {
      loadOrders();
      loadWishlist();
    }
  }, [session, isGuestMode, loadOrders, loadWishlist]);

  const handleContinueAsGuest = async () => {
    try {
      await ensureGuestSession();
      setIsGuestMode(true);
      setAuthOpen(false);
      showToast('Navegando en modo invitado · Compra directa habilitada');
    } catch {
      setIsGuestMode(true);
      setAuthOpen(false);
    }
  };

  const handleAddToCart = (product: ProductItem, quantity = 1, selectedColor?: string) => {
    const color = selectedColor || product.colors[0] || 'Edición Única';
    setCartItems((prev) => {
      const existing = prev.find(
        (line) => line.product.id === product.id && line.selectedColor === color,
      );
      if (existing) {
        return prev.map((line) =>
          line.product.id === product.id && line.selectedColor === color
            ? { ...line, quantity: Math.min(10, line.quantity + quantity) }
            : line,
        );
      }
      return [...prev, { product, quantity, selectedColor: color }];
    });
    setCartOpen(true);
    showToast(`${product.shortName} agregado a tu bolsa`);
  };

  const handleUpdateQty = (productId: string, selectedColor: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((line) =>
          line.product.id === productId && line.selectedColor === selectedColor
            ? { ...line, quantity: line.quantity + delta }
            : line,
        )
        .filter((line) => line.quantity > 0),
    );
  };

  const handleRemoveItem = (productId: string, selectedColor: string) => {
    setCartItems((prev) =>
      prev.filter(
        (line) => !(line.product.id === productId && line.selectedColor === selectedColor),
      ),
    );
  };

  const handleToggleWishlist = async (productId: string) => {
    try {
      if (!session && !isGuestMode) {
        await ensureGuestSession();
        setIsGuestMode(true);
      }
      const res = await toggleWishlistApi(productId);
      setWishlistIds(res.productIds);
      showToast(res.saved ? 'Guardado en tus favoritos' : 'Eliminado de favoritos');
    } catch {
      setWishlistIds((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
      );
    }
  };

  const handleSelectProductById = (productId: string) => {
    const found = PRODUCT_MAP.get(productId) || products.find((p) => p.id === productId);
    if (found) {
      setInspectedProduct(found);
    }
  };

  const handleShare = useCallback(
    async (product?: ProductItem) => {
      const shareUrl =
        typeof window !== 'undefined'
          ? product
            ? `${window.location.origin}/#coleccion`
            : window.location.href
          : 'https://rafastore.app';
      const outcome = await shareStoreLink({
        title: product ? `${product.name} · Rafa Store` : 'Rafa Store — Moda, Accesorios & Belleza 3D',
        text: product
          ? `Descubre ${product.name} en 3D en Rafa Store.`
          : 'Explora Rafa Store: moda, accesorios y belleza con visor 3D interactivo.',
        url: shareUrl,
      });
      showToast(
        outcome === 'shared'
          ? '¡Contenido listo para compartir!'
          : product
            ? `Enlace de ${product.shortName} copiado para compartir`
            : 'Enlace de Rafa Store copiado para compartir',
      );
    },
    [showToast],
  );

  const totalCartCount = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.quantity, 0),
    [cartItems],
  );

  return (
    <div className="relative min-h-screen bg-[#FAF8F5] text-[#181615]">
      <DynamicBackdrop />

      <div className="relative z-10">
        <Navbar
          cartCount={totalCartCount}
          session={session}
          remainingSeconds={remainingSeconds}
          isGuestMode={isGuestMode}
          onOpenCart={() => setCartOpen(true)}
          onOpenAuth={() => setAuthOpen(true)}
          onOpenSecurity={() => setSecurityOpen(true)}
          onOpenAdmin={() => setAdminOpen(true)}
          onShare={() => handleShare()}
        />

        <main id="inicio">
        {/* Hero Split with Interactive 3D Stage */}
        <section className="mx-auto max-w-[1320px] px-5 pb-16 pt-10 md:px-10 md:pb-24 md:pt-14">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Editorial Copy Left */}
            <div className="lg:col-span-5">
              <div className="mb-5 flex items-center gap-4">
                <SafeImage
                  src={BRAND_LOGO_URL}
                  alt="Emblema oficial Rafa Store"
                  className="h-20 w-20 sm:h-24 sm:w-24 shrink-0 rounded-2xl border border-[#A6824E]/35 bg-white object-contain p-1 shadow-sm"
                  fallbackLabel="RS"
                />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#A6824E]">
                    Moda · Accesorios · Belleza
                  </p>
                  <p className="mt-1 font-display text-lg font-medium text-[#181615]">
                    Rafa Store
                  </p>
                </div>
              </div>

              <h1 className="font-display text-5xl font-medium leading-[1.03] tracking-tight text-[#181615] md:text-6xl text-balance">
                Compra con estilo
              </h1>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a
                  href="#coleccion"
                  className="inline-flex items-center gap-2 rounded-full bg-[#181615] px-6 py-3.5 text-xs font-semibold text-[#FAF8F5] transition-colors hover:bg-[#2C2826]"
                >
                  <span>Explorar colección</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>

                <button
                  type="button"
                  onClick={() => handleShare(activeHeroProduct)}
                  data-testid="hero-share-btn"
                  className="inline-flex items-center gap-2 rounded-full border border-[#A6824E]/45 bg-white px-5 py-3.5 text-xs font-medium text-[#181615] transition-colors hover:border-[#A6824E] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5 text-[#A6824E]" />
                  <span>Compartir</span>
                </button>
              </div>
            </div>

            {/* Interactive 3D Stage Right */}
            <div className="relative lg:col-span-7">
              <div className="relative overflow-hidden rounded-2xl border border-[#181615]/10 bg-[#EFECE5]">
                <Product3DViewport
                  modelType={activeHeroProduct.model3DType}
                  isOpen={heroOpen3D}
                  autoRotate
                  fallbackImage={activeHeroProduct.studioImage}
                  fallbackAlt={activeHeroProduct.name}
                  className="h-[400px] w-full md:h-[520px]"
                />

                {/* Top-left quiet spec label */}
                <div className="pointer-events-none absolute left-4 top-4 flex max-w-[calc(100%-2rem)] flex-wrap items-center gap-x-1.5 rounded-full border border-[#181615]/10 bg-[#FAF8F5]/95 px-3.5 py-1.5 text-xs text-[#181615]">
                  <span className="truncate font-medium">{activeHeroProduct.shortName}</span>
                  <span className="text-[#5C554E]" aria-hidden="true">·</span>
                  <span className="font-mono-tabular shrink-0 font-semibold text-[#7A283B]">
                    {formatProductPrice(activeHeroProduct)}
                  </span>
                </div>

                {/* Collapsible Bottom Control Dock (Zero Center Occlusion) */}
                <div className="absolute bottom-3 left-1/2 z-20 w-[94%] max-w-[640px] -translate-x-1/2">
                  <div className="mb-1.5 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setHeroDockCollapsed((c) => !c)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#181615]/12 bg-[#FAF8F5]/95 px-3 py-1 text-[11px] font-medium text-[#5C554E] hover:text-[#181615] cursor-pointer"
                    >
                      {heroDockCollapsed ? (
                        <>
                          <ChevronUp className="h-3 w-3" />
                          <span>Mostrar controles 3D</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3 w-3" />
                          <span>Ocultar controles</span>
                        </>
                      )}
                    </button>
                  </div>

                  {!heroDockCollapsed && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#181615]/12 bg-[#FAF8F5]/95 p-2 shadow-lg">
                      <div className="flex flex-wrap items-center gap-1">
                        {heroShowcaseProducts.map((prod, idx) => (
                          <button
                            key={prod.id}
                            type="button"
                            onClick={() => setHeroProductIndex(idx)}
                            className={`whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                              heroProductIndex === idx
                                ? 'bg-[#181615] text-white'
                                : 'text-[#5C554E] hover:bg-[#F2EFE9] hover:text-[#181615]'
                            }`}
                          >
                            {prod.categoryLabel}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHeroOpen3D((v) => !v)}
                          data-testid="hero-toggle-open-3d"
                          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                            heroOpen3D
                              ? 'bg-[#7A283B] text-white'
                              : 'border border-[#181615]/20 bg-white text-[#181615]'
                          }`}
                        >
                          <RotateCw className="h-3 w-3" />
                          <span>
                            {heroOpen3D
                              ? activeHeroProduct.closeActionLabel
                              : activeHeroProduct.openActionLabel}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Spatial Lens Sphere & Infinite Grid */}
        <LensGallery3D onSelectProduct={handleSelectProductById} />

        {/* Section 3: Curated Collection & Editorial Lookbook */}
        <CollectionSection
          products={products}
          wishlistIds={wishlistIds}
          onInspect3D={(prod) => setInspectedProduct(prod)}
          onAddToCart={(prod) => handleAddToCart(prod, 1)}
          onToggleWishlist={handleToggleWishlist}
        />
      </main>

      {/* Clean Luxury Footer */}
      <footer className="border-t border-[#181615]/10 bg-[#F2EFE9]/85 py-14">
        <div className="mx-auto flex max-w-[1320px] flex-col items-center justify-between gap-8 px-5 md:flex-row md:px-10">
          <div className="flex items-center gap-4">
            <SafeImage
              src={BRAND_LOGO_URL}
              alt="Rafa Store"
              className="h-24 w-24 shrink-0 rounded-2xl border border-[#A6824E]/35 bg-white object-contain p-1.5 shadow-sm"
            />
            <div>
              <p className="font-display text-2xl font-semibold text-[#181615]">Rafa Store</p>
              <p className="text-xs text-[#5C554E]">Moda · Accesorios · Belleza · Compra con estilo</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-[#5C554E]">
            <a href="#coleccion" className="hover:text-[#181615]">
              Colección
            </a>
            <a href="#galeria-espacial" className="hover:text-[#181615]">
              Galería 3D
            </a>
            <a href="#lookbook" className="hover:text-[#181615]">
              Lookbook
            </a>
            <button
              type="button"
              onClick={() => handleShare()}
              className="inline-flex items-center gap-1.5 hover:text-[#181615] cursor-pointer"
            >
              <Share2 className="h-3.5 w-3.5 text-[#A6824E]" />
              <span>Compartir</span>
            </button>
            <button
              type="button"
              onClick={() => setSecurityOpen(true)}
              className="hover:text-[#181615] cursor-pointer"
            >
              Arquitectura & Seguridad
            </button>
            <button
              type="button"
              onClick={() => setAdminOpen(true)}
              data-testid="footer-admin-btn"
              className="hover:text-[#181615] cursor-pointer"
            >
              Panel Tienda · Analíticas
            </button>
            <button
              type="button"
              onClick={() => setAuthOpen(true)}
              className="hover:text-[#181615] cursor-pointer"
            >
              Mi Cuenta / Invitado
            </button>
          </div>
        </div>
      </footer>
      </div>

      {/* Modals & Drawers */}
      <Product3DModal
        product={inspectedProduct}
        isSaved={inspectedProduct ? wishlistIds.includes(inspectedProduct.id) : false}
        onClose={() => setInspectedProduct(null)}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
        onShare={handleShare}
      />

      <AuthModal
        open={authOpen}
        session={session}
        remainingSeconds={remainingSeconds}
        orders={orders}
        onClose={() => setAuthOpen(false)}
        onContinueAsGuest={handleContinueAsGuest}
        onSessionChange={(next) => {
          setSession(next);
          if (next) setIsGuestMode(false);
        }}
        onOrdersRefresh={loadOrders}
      />

      <CartDrawer
        open={cartOpen}
        items={cartItems}
        session={session}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => setCartItems([])}
        onOrderCreated={(ord) => {
          setOrders((prev) => [ord, ...prev]);
          showToast(`Pedido ${ord.orderCode} confirmado con cifrado`);
        }}
      />

      <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />

      <AdminDashboardModal
        open={adminOpen}
        onClose={() => setAdminOpen(false)}
        onNotifyToast={showToast}
      />

      {/* Subtle Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 rounded-full border border-[#181615]/15 bg-[#181615] px-5 py-3 text-xs font-medium text-[#FAF8F5] shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
