import { useMemo, useState } from 'react';
import { Box, Heart, Plus, Search } from 'lucide-react';
import {
  formatProductPrice,
  type ProductCategory,
  type ProductItem,
} from '../shared/catalog';
import { SafeImage } from './SafeImage';

interface CollectionSectionProps {
  products: ProductItem[];
  wishlistIds: string[];
  onInspect3D: (product: ProductItem) => void;
  onAddToCart: (product: ProductItem) => void;
  onToggleWishlist: (productId: string) => void;
}

const CATEGORY_TABS: Array<{ id: ProductCategory | 'all'; label: string }> = [
  { id: 'all', label: 'Todas' },
  { id: 'relojeria', label: 'Relojería' },
  { id: 'joyeria', label: 'Joyería' },
  { id: 'marroquineria', label: 'Bolsos' },
  { id: 'capilar', label: 'Cabello' },
  { id: 'belleza', label: 'Skincare & Labios' },
  { id: 'optica', label: 'Óptica' },
];

export function CollectionSection({
  products,
  wishlistIds,
  onInspect3D,
  onAddToCart,
  onToggleWishlist,
}: CollectionSectionProps) {
  const [selectedCategory, setSelectedCategory] = useState<ProductCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((item) => {
      const catMatch = selectedCategory === 'all' || item.category === selectedCategory;
      const qMatch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.categoryLabel.toLowerCase().includes(q) ||
        item.edition.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [products, selectedCategory, searchQuery]);

  const lookbookChapters = useMemo(() => {
    const featured = products.filter((item) => item.lookbookFeatured);
    return featured.length > 0 ? featured : products.slice(0, 6);
  }, [products]);

  return (
    <>
      {/* Curated Collection Grid */}
      <section id="coleccion" className="py-20 md:py-28">
        <div className="mx-auto max-w-[1320px] px-5 md:px-10">
          <div className="mb-10 flex flex-col gap-6 border-b border-[#181615]/10 pb-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="font-display text-3xl font-medium tracking-tight text-[#181615] md:text-5xl text-balance">
                  Nuestra Colección
                </h2>
              </div>

              <div className="relative w-full md:w-72">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C554E]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar pieza, marca o material..."
                  aria-label="Buscar producto"
                  className="h-10 w-full rounded-full border border-[#181615]/15 bg-white pl-10 pr-4 text-xs text-[#181615] placeholder:text-[#5C554E]/70 focus:border-[#A6824E] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div
                role="group"
                aria-label="Filtrar colección por categoría"
                className="inline-flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-full border border-[#181615]/12 bg-[#F2EFE9] p-1"
              >
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedCategory(tab.id)}
                    className={`whitespace-nowrap shrink-0 rounded-full px-3 sm:px-3.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer ${
                      selectedCategory === tab.id
                        ? 'bg-[#181615] text-[#FAF8F5]'
                        : 'text-[#5C554E] hover:text-[#181615]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {visibleProducts.length === 0 ? (
            <div className="rounded-2xl border border-[#181615]/10 bg-[#F2EFE9]/70 px-6 py-16 text-center">
              <p className="font-display text-2xl text-[#181615]">
                Sin coincidencias para tu búsqueda
              </p>
              <p className="mt-2 text-sm text-[#5C554E]">
                Ajusta el filtro o limpia el término de búsqueda para ver toda la colección.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('all');
                  setSearchQuery('');
                }}
                className="mt-6 rounded-full bg-[#181615] px-5 py-2.5 text-xs font-medium text-white hover:bg-[#2C2826] cursor-pointer"
              >
                Restablecer filtros
              </button>
            </div>
          ) : (
            <div
              data-testid="collection-grid"
              className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4"
            >
              {visibleProducts.map((product) => {
                const isSaved = wishlistIds.includes(product.id);
                const hasDistinctModel = product.modelImage !== product.studioImage;

                return (
                  <article
                    key={product.id}
                    data-testid={`product-card-${product.id}`}
                    className="group flex flex-col justify-between border-b border-[#181615]/10 pb-6 transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div>
                      <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-[#EFECE5]">
                        <button
                          type="button"
                          onClick={() => onInspect3D(product)}
                          aria-label={`Inspeccionar ${product.shortName}`}
                          className="block h-full w-full cursor-pointer text-left"
                        >
                          {product.studioUsesFourViewTl ? (
                            <div
                              role="img"
                              aria-label={product.name}
                              className={`h-full w-full bg-no-repeat transition-all duration-500 ${
                                hasDistinctModel
                                  ? 'group-hover:opacity-0'
                                  : 'group-hover:scale-[1.03]'
                              }`}
                              style={{
                                backgroundImage: `url(${product.studioImage})`,
                                backgroundSize: '204% 204%',
                                backgroundPosition: '1% 1%',
                              }}
                            />
                          ) : (
                            <SafeImage
                              src={product.studioImage}
                              alt={product.name}
                              className={`h-full w-full object-cover transition-all duration-500 ${
                                hasDistinctModel
                                  ? 'group-hover:opacity-0'
                                  : 'group-hover:scale-[1.03]'
                              }`}
                            />
                          )}

                          {hasDistinctModel && (
                            <SafeImage
                              src={product.modelImage}
                              alt={`${product.name} en editorial`}
                              className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleWishlist(product.id);
                          }}
                          aria-label={
                            isSaved
                              ? `Quitar ${product.shortName} de favoritos`
                              : `Guardar ${product.shortName} en favoritos`
                          }
                          className="absolute right-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#181615]/10 bg-[#FAF8F5]/95 text-[#181615] transition-colors hover:bg-white cursor-pointer"
                        >
                          <Heart
                            className={`h-4 w-4 ${
                              isSaved ? 'fill-[#7A283B] text-[#7A283B]' : 'text-[#181615]'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="mt-4 flex items-center gap-2 text-xs text-[#5C554E]">
                        <span>{product.categoryLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{product.edition}</span>
                      </div>

                      <div className="mt-1.5 flex items-baseline justify-between gap-3">
                        <h3 className="min-w-0 flex-1 font-display text-xl font-medium leading-tight text-[#181615]">
                          <button
                            type="button"
                            onClick={() => onInspect3D(product)}
                            className="text-left transition-colors hover:text-[#7A283B] cursor-pointer"
                          >
                            {product.shortName}
                          </button>
                        </h3>
                        <span className="font-mono-tabular shrink-0 text-sm font-semibold text-[#181615]">
                          {formatProductPrice(product)}
                        </span>
                      </div>

                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#5C554E]">
                        {product.subtitle}
                      </p>
                    </div>

                    <div className="mt-5">
                      <button
                        type="button"
                        onClick={() => onAddToCart(product)}
                        aria-label={`Agregar ${product.shortName} a la bolsa`}
                        className="inline-flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#181615] px-4 py-2.5 text-xs font-medium text-[#FAF8F5] transition-colors hover:bg-[#2C2826] cursor-pointer min-h-[40px]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Agregar a la bolsa</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Curated Editorial Lookbook Story Chapters */}
      <section id="lookbook" className="border-t border-[#181615]/10 bg-[#FAF8F5] py-20 md:py-28">
        <div className="mx-auto max-w-[1320px] px-5 md:px-10">
          <div className="mb-16 max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-[#A6824E]">
              Narrativa Editorial & Materialidad
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#181615] md:text-5xl text-balance">
              Cada textura cuenta una historia antes de abrirse.
            </h2>
          </div>

          <div className="space-y-24">
            {lookbookChapters.map((product, index) => {
              const reversed = index % 2 === 1;
              return (
                <div
                  key={product.id}
                  className="grid grid-cols-1 items-stretch gap-8 border-t border-[#181615]/10 pt-12 lg:grid-cols-12 lg:gap-12"
                >
                  <div
                    className={`flex flex-col justify-between lg:col-span-5 ${
                      reversed ? 'lg:order-2' : ''
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#A6824E]">
                        {product.storyEyebrow}
                      </p>
                      <h3 className="mt-3 font-display text-3xl font-medium leading-tight text-[#181615] md:text-4xl text-balance">
                        {product.storyHeadline}
                      </h3>
                      <p className="mt-4 max-w-md text-sm leading-relaxed text-[#5C554E] md:text-base">
                        {product.storyCopy}
                      </p>

                      <dl className="mt-8 divide-y divide-[#181615]/10 border-y border-[#181615]/10">
                        {product.specs.slice(0, 3).map((spec) => (
                          <div
                            key={spec.label}
                            className="grid grid-cols-12 gap-3 py-2.5 text-xs"
                          >
                            <dt className="col-span-5 font-semibold tracking-wider text-[#181615]">
                              {spec.label}
                            </dt>
                            <dd className="col-span-7 text-[#5C554E]">{spec.value}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>

                    <div className="mt-8 flex flex-wrap items-center gap-4">
                      <button
                        type="button"
                        onClick={() => onInspect3D(product)}
                        className="inline-flex items-center gap-2 rounded-full bg-[#181615] px-6 py-3 text-xs font-medium text-[#FAF8F5] transition-colors hover:bg-[#2C2826] cursor-pointer"
                      >
                        <Box className="h-4 w-4 text-[#D8B982]" />
                        <span>{product.openActionLabel}</span>
                      </button>
                      <span className="font-mono-tabular text-sm font-medium text-[#181615]">
                        {formatProductPrice(product)}
                      </span>
                    </div>
                  </div>

                  <div
                    className={`grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7 ${
                      reversed ? 'lg:order-1' : ''
                    }`}
                  >
                    <div className="overflow-hidden rounded-2xl bg-[#EFECE5]">
                      <SafeImage
                        src={product.modelImage}
                        alt={`${product.name} lookbook`}
                        className="h-full min-h-[260px] w-full object-cover"
                      />
                    </div>
                    <div className="relative min-h-[260px] overflow-hidden rounded-2xl bg-[#EFECE5]">
                      <SafeImage
                        src={product.studioImage}
                        alt={`${product.name} estudio`}
                        className="h-full min-h-[260px] w-full object-cover"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
