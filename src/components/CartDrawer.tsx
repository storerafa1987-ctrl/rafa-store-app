import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Lock, MessageCircle, Minus, Plus, Trash2, X } from 'lucide-react';
import { createOrder, type AuthSessionState, type OrderRecord } from '../client/api';
import { formatPrice, type ProductItem } from '../shared/catalog';
import { SafeImage } from './SafeImage';

export interface CartLine {
  product: ProductItem;
  quantity: number;
  selectedColor: string;
}

interface CartDrawerProps {
  open: boolean;
  items: CartLine[];
  session: AuthSessionState | null;
  onClose: () => void;
  onUpdateQty: (productId: string, selectedColor: string, delta: number) => void;
  onRemoveItem: (productId: string, selectedColor: string) => void;
  onClearCart: () => void;
  onOrderCreated: (order: OrderRecord) => void;
}

export function CartDrawer({
  open,
  items,
  session,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOrderCreated,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState(session?.user.name || '');
  const [customerEmail, setCustomerEmail] = useState(session?.user.email || '');
  const [phone, setPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);

  useEffect(() => {
    if (session?.user) {
      setCustomerName((prev) => prev || session.user.name);
      setCustomerEmail((prev) => prev || session.user.email);
    }
  }, [session]);

  if (!open) return null;

  const subtotalCents = items.reduce((sum, l) => sum + l.product.priceCents * l.quantity, 0);

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const order = await createOrder({
        customerName: customerName || session?.user.name || '',
        customerEmail: customerEmail || session?.user.email || '',
        phone,
        shippingAddress,
        notes,
        items: items.map((l) => ({
          productId: l.product.id,
          quantity: l.quantity,
          selectedColor: l.selectedColor,
        })),
      });
      setConfirmedOrder(order);
      onOrderCreated(order);
      onClearCart();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bolsa de compras"
      className="fixed inset-0 z-50 flex justify-end bg-[#181615]/55"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col bg-[#FAF8F5] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#181615]/10 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-medium text-[#181615]">Tu Bolsa</h2>
            <p className="text-xs text-[#5C554E]">
              {session ? `Sesión de ${session.user.name}` : 'Compra rápida como invitado o con cuenta'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setConfirmedOrder(null);
              onClose();
            }}
            aria-label="Cerrar bolsa"
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#181615]/15 bg-white text-[#181615] hover:bg-[#F2EFE9] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {confirmedOrder ? (
            <div className="rounded-2xl border border-[#A6824E]/35 bg-white p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-[#A6824E]" />
              <h3 className="mt-3 font-display text-2xl font-medium text-[#181615]">
                Pedido {confirmedOrder.orderCode} Confirmado
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[#5C554E]">
                Tus datos de envío fueron validados en el servidor y cifrados con AES-256-GCM bajo
                aislamiento RLS.
              </p>
              <div className="mt-5 rounded-xl bg-[#F2EFE9] p-4 text-left text-xs space-y-1.5">
                <p>
                  <strong className="text-[#181615]">Titular:</strong>{' '}
                  {confirmedOrder.shipping.customerName}
                </p>
                <p>
                  <strong className="text-[#181615]">Entrega:</strong>{' '}
                  {confirmedOrder.shipping.shippingAddress}
                </p>
                <p className="font-mono-tabular font-semibold text-[#181615]">
                  Total verificado: {formatPrice(confirmedOrder.totalCents)}
                </p>
                <p className="pt-1 text-[11px] text-[#5C554E]">
                  Resumen notificado a{' '}
                  <strong className="text-[#181615]">
                    {confirmedOrder.merchantNotification?.targetEmail || 'store.rafa.1987@gmail.com'}
                  </strong>{' '}
                  y{' '}
                  <strong className="text-[#181615]">
                    {confirmedOrder.merchantNotification?.targetPhone || '+59177394628'}
                  </strong>
                  .
                </p>
              </div>
              {confirmedOrder.merchantNotification?.whatsappUrl?.startsWith('https://wa.me/') && (
                <a
                  href={confirmedOrder.merchantNotification.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#7A283B] py-3 text-xs font-semibold text-white transition-opacity hover:opacity-90"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Enviar comprobante por WhatsApp (+591 77394628)</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  onClose();
                }}
                className="mt-3 w-full rounded-full bg-[#181615] py-3 text-xs font-semibold text-white cursor-pointer"
              >
                Seguir explorando
              </button>
            </div>
          ) : items.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-display text-2xl text-[#181615]">Tu bolsa está vacía</p>
              <p className="mt-2 text-xs text-[#5C554E]">
                Explora nuestra colección 3D y agrega tus piezas favoritas.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              <ul className="divide-y divide-[#181615]/10">
                {items.map((line) => (
                  <li
                    key={`${line.product.id}-${line.selectedColor}`}
                    className="flex gap-4 py-4"
                  >
                    <SafeImage
                      src={line.product.studioImage}
                      alt={line.product.shortName}
                      className="h-20 w-24 shrink-0 rounded-xl object-cover bg-[#EFECE5]"
                    />
                    <div className="flex flex-1 flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-sm font-medium text-[#181615]">
                            {line.product.shortName}
                          </h3>
                          <button
                            type="button"
                            onClick={() => onRemoveItem(line.product.id, line.selectedColor)}
                            aria-label={`Quitar ${line.product.shortName}`}
                            className="text-[#5C554E] hover:text-[#7A283B] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <p className="text-xs text-[#5C554E]">{line.selectedColor}</p>
                      </div>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="inline-flex items-center rounded-full border border-[#181615]/15 bg-white">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(line.product.id, line.selectedColor, -1)}
                            aria-label="Restar unidad"
                            className="p-1.5 text-[#181615] cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="font-mono-tabular px-2.5 text-xs font-medium">
                            {line.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(line.product.id, line.selectedColor, 1)}
                            aria-label="Sumar unidad"
                            className="p-1.5 text-[#181615] cursor-pointer"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                        <span className="font-mono-tabular text-sm font-semibold text-[#181615]">
                          {line.product.priceLabel === 'Precio Variado'
                            ? 'Precio Variado'
                            : formatPrice(line.product.priceCents * line.quantity)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <form onSubmit={handleCheckout} className="space-y-3 border-t border-[#181615]/10 pt-5">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#181615]">
                  <Lock className="h-3.5 w-3.5 text-[#A6824E]" />
                  <span>Datos de envío cifrados</span>
                </div>

                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nombre completo"
                  aria-label="Nombre completo"
                  className="h-10 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-xs text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="Correo electrónico"
                  aria-label="Correo electrónico"
                  className="h-10 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-xs text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Teléfono (7 a 15 dígitos)"
                  aria-label="Teléfono"
                  className="h-10 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-xs text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Dirección completa de entrega"
                  aria-label="Dirección de entrega"
                  className="h-10 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-xs text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Notas de entrega (opcional)"
                  aria-label="Notas de entrega"
                  className="h-10 w-full rounded-xl border border-[#181615]/15 bg-white px-3.5 text-xs text-[#181615] focus:border-[#A6824E] focus:outline-none"
                />

                {error && (
                  <p role="alert" className="rounded-lg bg-[#7A283B]/10 px-3 py-2 text-xs text-[#7A283B]">
                    {error}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 text-sm font-semibold text-[#181615]">
                  <span>Subtotal</span>
                  <span className="font-mono-tabular text-lg">{formatPrice(subtotalCents)}</span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-full bg-[#181615] py-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#2C2826] disabled:opacity-60 cursor-pointer min-h-[44px]"
                >
                  {submitting ? 'Procesando pedido seguro...' : 'Confirmar pedido protegido'}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
