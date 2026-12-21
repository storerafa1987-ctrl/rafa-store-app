import { useEffect, useState } from 'react';
import { Box, Heart, Minus, Plus, RotateCw, Share2, X } from 'lucide-react';
import {
  formatPrice,
  formatProductPrice,
  type FourViewLayout,
  type ProductItem,
} from '../shared/catalog';
import { Product3DViewport } from './Product3DViewport';
import { SafeImage } from './SafeImage';

interface Product3DModalProps {
  product: ProductItem | null;
  isSaved: boolean;
  onClose: () => void;
  onAddToCart: (product: ProductItem, qty: number, color: string) => void;
  onToggleWishlist: (productId: string) => void;
  onShare: (product: ProductItem) => void;
}

type InspectorView = '3d' | 'studio' | 'model' | 'angles';
type StudioAngle = 'tl' | 'tr' | 'bl' | 'br';

const ANGLE_LABELS: Array<{ id: StudioAngle; label: string }> = [
  { id: 'tl', label: 'Frontal' },
  { id: 'tr', label: 'Tres Cuartos' },
  { id: 'bl', label: 'Lateral' },
  { id: 'br', label: 'Posterior 3/4' },
];

function getAngleFrameStyle(
  layout: FourViewLayout,
  angle: StudioAngle,
): { wrapperClass: string; backgroundSize: string; backgroundPosition: string } {
  if (layout === 'strip4') {
    const posByAngle: Record<StudioAngle, string> = {
      tl: '0% 50%',
      tr: '33.33% 50%',
      bl: '66.67% 50%',
      br: '100% 50%',
    };
    return {
      wrapperClass: 'h-full aspect-[46/100] rounded-lg shadow-sm',
      backgroundSize: '406% 100%',
      backgroundPosition: posByAngle[angle],
    };
  }

  if (layout === 'collage-left-3') {
    if (angle === 'tl') {
      return {
        wrapperClass: 'h-full aspect-[8/9] rounded-lg shadow-sm',
        backgroundSize: '204% 100%',
        backgroundPosition: '0% 50%',
      };
    }
    if (angle === 'tr') {
      return {
        wrapperClass: 'h-full w-full',
        backgroundSize: '204% 204%',
        backgroundPosition: '100% 0%',
      };
    }
    if (angle === 'bl') {
      return {
        wrapperClass: 'h-full aspect-[8/9] rounded-lg shadow-sm',
        backgroundSize: '408% 204%',
        backgroundPosition: '66.67% 100%',
      };
    }
    return {
      wrapperClass: 'h-full aspect-[8/9] rounded-lg shadow-sm',
      backgroundSize: '408% 204%',
      backgroundPosition: '100% 100%',
    };
  }

  // Standard 2x2 grid
  const pos2x2: Record<StudioAngle, string> = {
    tl: '1% 1%',
    tr: '99% 1%',
    bl: '1% 99%',
    br: '99% 99%',
  };
  return {
    wrapperClass: 'h-full w-full',
    backgroundSize: '204% 204%',
    backgroundPosition: pos2x2[angle],
  };
}

export function Product3DModal({
  product,
  isSaved,
  onClose,
  onAddToCart,
  onToggleWishlist,
  onShare,
}: Product3DModalProps) {
  const [view, setView] = useState<InspectorView>('studio');
  const [isOpen3D, setIsOpen3D] = useState(true);
  const [depthPercent, setDepthPercent] = useState<number>(100);
  const [autoRotate, setAutoRotate] = useState(true);
  const [selectedAngle, setSelectedAngle] = useState<StudioAngle>('tl');
  const [selectedColor, setSelectedColor] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (!product) return;
    setView(product.hasCustom3D ? '3d' : 'studio');
    setIsOpen3D(true);
    setDepthPercent(100);
    setAutoRotate(true);
    setSelectedAngle('tl');
    setSelectedColor(product.colors[0] || '');
    setQty(1);
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const hasDistinctModel = product.modelImage !== product.studioImage;
  const layout: FourViewLayout = product.fourViewLayout || '2x2';
  const activeAngleObj = ANGLE_LABELS.find((a) => a.id === selectedAngle) || ANGLE_LABELS[0];
  const angleFrame = getAngleFrameStyle(layout, selectedAngle);

  const toggleOpen3D = () => {
    const next = !isOpen3D;
    setIsOpen3D(next);
    setDepthPercent(next ? 100 : 0);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-product-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#181615]/60 p-4 md:p-8"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative grid max-h-[92vh] w-full max-w-[1120px] grid-cols-1 overflow-y-auto rounded-2xl border border-[#181615]/15 bg-[#FAF8F5] shadow-2xl lg:grid-cols-12">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar visor de producto"
          className="absolute right-4 top-4 z-30 inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#181615]/15 bg-white text-[#181615] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Left Visual Stage */}
        <div className="flex flex-col justify-between bg-[#EFECE5] p-5 md:p-7 lg:col-span-7">
          <div className="relative overflow-hidden rounded-xl bg-[#E8E2D6]">
            {view === '3d' && product.hasCustom3D && (
              <Product3DViewport
                modelType={product.model3DType}
                isOpen={isOpen3D}
                openProgressOverride={depthPercent / 100}
                autoRotate={autoRotate}
                fallbackImage={product.studioImage}
                fallbackAlt={product.name}
                className="h-[340px] w-full md:h-[440px]"
              />
            )}

            {view === 'studio' && (
              <div className="relative h-[340px] w-full overflow-hidden md:h-[440px]">
                {product.studioUsesFourViewTl ? (
                  <div
                    role="img"
                    aria-label={`${product.name} en estudio`}
                    className="h-full w-full bg-no-repeat"
                    style={{
                      backgroundImage: `url(${product.studioImage})`,
                      backgroundSize: '204% 204%',
                      backgroundPosition: '1% 1%',
                    }}
                  />
                ) : (
                  <SafeImage
                    src={product.studioImage}
                    alt={`${product.name} en estudio`}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
            )}

            {view === 'model' && hasDistinctModel && (
              <div className="h-[340px] w-full md:h-[440px]">
                <SafeImage
                  src={product.modelImage}
                  alt={`${product.name} editorial`}
                  className="h-full w-full object-cover"
                />
              </div>
            )}

            {view === 'angles' && product.fourViewImage && (
              <div className="flex h-[340px] w-full items-center justify-center overflow-hidden bg-[#EFECE5] md:h-[440px]">
                <div
                  role="img"
                  aria-label={`${product.name} vista ${activeAngleObj.label}`}
                  className={`bg-no-repeat transition-all duration-300 ${angleFrame.wrapperClass}`}
                  style={{
                    backgroundImage: `url(${product.fourViewImage})`,
                    backgroundSize: angleFrame.backgroundSize,
                    backgroundPosition: angleFrame.backgroundPosition,
                  }}
                />
              </div>
            )}
          </div>

          {/* Interactive 3D & View Controls */}
          <div className="mt-4 space-y-3">
            {view === '3d' && product.hasCustom3D && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#181615]/10 bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={toggleOpen3D}
                  className="inline-flex items-center gap-2 rounded-full bg-[#181615] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#2C2826] cursor-pointer"
                >
                  <Box className="h-3.5 w-3.5 text-[#D8B982]" />
                  <span>{isOpen3D ? product.closeActionLabel : product.openActionLabel}</span>
                </button>

                <label className="flex flex-1 items-center gap-3 text-xs text-[#5C554E] min-w-[160px]">
                  <span className="whitespace-nowrap font-medium text-[#181615]">Apertura</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={depthPercent}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDepthPercent(val);
                      setIsOpen3D(val >= 50);
                    }}
                    className="w-full accent-[#7A283B] cursor-pointer"
                  />
                  <span className="font-mono-tabular w-9 text-right">{depthPercent}%</span>
                </label>

                <button
                  type="button"
                  onClick={() => setAutoRotate((r) => !r)}
                  aria-pressed={autoRotate}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                    autoRotate
                      ? 'border-[#A6824E] bg-[#A6824E]/10 text-[#181615]'
                      : 'border-[#181615]/15 text-[#5C554E]'
                  }`}
                >
                  <RotateCw className="h-3 w-3" />
                  <span>Giro</span>
                </button>
              </div>
            )}

            {view === 'angles' && product.fourViewImage && (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#181615]/10 bg-white p-2">
                {ANGLE_LABELS.map((angle) => (
                  <button
                    key={angle.id}
                    type="button"
                    onClick={() => setSelectedAngle(angle.id)}
                    className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      selectedAngle === angle.id
                        ? 'bg-[#181615] text-white'
                        : 'text-[#5C554E] hover:bg-[#F2EFE9]'
                    }`}
                  >
                    {angle.label}
                  </button>
                ))}
              </div>
            )}

            <div
              role="tablist"
              aria-label="Cambiar perspectiva del producto"
              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#181615]/10 bg-white p-1.5"
            >
              {product.hasCustom3D && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === '3d'}
                  onClick={() => setView('3d')}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium cursor-pointer ${
                    view === '3d' ? 'bg-[#7A283B] text-white' : 'text-[#5C554E] hover:text-[#181615]'
                  }`}
                >
                  Modelo 3D
                </button>
              )}
              <button
                type="button"
                role="tab"
                aria-selected={view === 'studio'}
                onClick={() => setView('studio')}
                className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium cursor-pointer ${
                  view === 'studio'
                    ? 'bg-[#7A283B] text-white'
                    : 'text-[#5C554E] hover:text-[#181615]'
                }`}
              >
                Estudio
              </button>
              {hasDistinctModel && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'model'}
                  onClick={() => setView('model')}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium cursor-pointer ${
                    view === 'model'
                      ? 'bg-[#7A283B] text-white'
                      : 'text-[#5C554E] hover:text-[#181615]'
                  }`}
                >
                  Lookbook
                </button>
              )}
              {product.fourViewImage && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={view === 'angles'}
                  onClick={() => setView('angles')}
                  className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium cursor-pointer ${
                    view === 'angles'
                      ? 'bg-[#7A283B] text-white'
                      : 'text-[#5C554E] hover:text-[#181615]'
                  }`}
                >
                  4 Ángulos
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Purchase Column */}
        <div className="flex flex-col justify-between p-6 md:p-8 lg:col-span-5">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#5C554E]">
              <span>{product.categoryLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{product.sku}</span>
            </div>

            <h2
              id="modal-product-title"
              className="mt-2 font-display text-3xl font-medium leading-tight text-[#181615]"
            >
              {product.name}
            </h2>

            <p className="mt-3 font-mono-tabular text-2xl font-semibold text-[#181615]">
              {formatProductPrice(product)}
            </p>

            <p className="mt-4 text-sm leading-relaxed text-[#5C554E]">{product.description}</p>

            {/* Color / Edition selector */}
            <div className="mt-6">
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#181615]">
                Acabado
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.colors.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setSelectedColor(color)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      selectedColor === color
                        ? 'border-[#181615] bg-[#181615] text-white'
                        : 'border-[#181615]/15 bg-white text-[#5C554E] hover:border-[#181615]/40'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>

            {/* Specs table */}
            <dl className="mt-6 divide-y divide-[#181615]/10 border-y border-[#181615]/10">
              {product.specs.map((s) => (
                <div key={s.label} className="grid grid-cols-12 gap-3 py-2.5 text-xs">
                  <dt className="col-span-5 font-semibold tracking-wider text-[#181615]">
                    {s.label}
                  </dt>
                  <dd className="col-span-7 text-[#5C554E]">{s.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="mt-8 space-y-2.5">
            <div className="flex items-center gap-3">
              <div className="inline-flex shrink-0 items-center rounded-full border border-[#181615]/15 bg-white px-2 py-1">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  aria-label="Disminuir cantidad"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#181615] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono-tabular w-8 text-center text-sm font-medium">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(10, q + 1))}
                  aria-label="Aumentar cantidad"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#181615] hover:bg-[#F2EFE9] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onAddToCart(product, qty, selectedColor);
                  onClose();
                }}
                className="flex-1 whitespace-nowrap rounded-full bg-[#181615] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#2C2826] cursor-pointer min-h-[44px]"
              >
                Agregar a la bolsa ·{' '}
                {product.priceLabel === 'Precio Variado'
                  ? 'Precio Variado'
                  : formatPrice(product.priceCents * qty)}
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Guardar en favoritos"
                className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[#181615]/15 bg-white px-4 text-xs font-medium text-[#181615] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
              >
                <Heart
                  className={`h-3.5 w-3.5 ${isSaved ? 'fill-[#7A283B] text-[#7A283B]' : ''}`}
                />
                <span>{isSaved ? 'En favoritos' : 'Favoritos'}</span>
              </button>

              <button
                type="button"
                onClick={() => onShare(product)}
                aria-label={`Compartir ${product.shortName}`}
                className="flex-1 inline-flex h-10 items-center justify-center gap-2 rounded-full border border-[#A6824E]/45 bg-white px-4 text-xs font-medium text-[#181615] transition-colors hover:bg-[#F2EFE9] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5 text-[#A6824E]" />
                <span>Compartir</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
