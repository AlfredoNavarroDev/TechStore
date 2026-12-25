"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Lock,
  Minus,
  Plus,
  Receipt,
  ShieldCheck,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
} from "lucide-react";
import { useSession } from "next-auth/react";
import {
  getCart,
  removeCartItem,
  updateCartItem,
  type CartActor,
  type CartView,
} from "@/lib/cart-client";
import CouponInput from "./components/coupon-input";
import { CartSuggestions } from "./components/cart-suggestions";
import { EmptyCartRecommendations } from "./components/empty-cart-recommendations";
import { Skeleton } from "@/components/ui/skeleton";

function CartSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-7 w-28" />
        </div>
        <Skeleton className="h-6 w-56 rounded-full" />
      </div>

      <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <section className="liquid-glass flex flex-col gap-4 rounded-xl border border-border/80 bg-card/45 p-6 lg:col-span-7">
          <Skeleton className="h-5 w-32" />
          <div className="flex flex-col gap-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-lg" />
            ))}
          </div>
        </section>
        <aside className="liquid-glass flex flex-col gap-5 rounded-xl border border-border/80 bg-card/45 p-6 lg:col-span-5">
          <Skeleton className="h-5 w-40" />
          <div className="flex flex-col gap-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-4 w-full" />
            ))}
          </div>
          <Skeleton className="h-12 w-full rounded-full" />
        </aside>
      </div>
    </div>
  );
}

// Invitado (Redis) o autenticado (Postgres) — cart-client.ts resuelve cuál
// según la sesión. El checkout sigue exigiendo login (FR-021), eso no cambia acá.
export default function CartPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cart, setCart] = useState<CartView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

  const actor: CartActor =
    sessionStatus === "authenticated" && session?.accessToken
      ? { accessToken: session.accessToken }
      : {};

  useEffect(() => {
    if (sessionStatus === "loading") return;
    let cancelled = false;
    getCart(actor)
      .then((data) => {
        if (!cancelled) setCart(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el carrito.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionStatus, session?.accessToken]);

  async function handleQuantityChange(itemId: string, quantity: number) {
    if (quantity < 1) return;
    setPendingItemId(itemId);
    setError(null);
    try {
      const updated = await updateCartItem(actor, itemId, quantity);
      setCart(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la cantidad.");
    } finally {
      setPendingItemId(null);
    }
  }

  async function handleRemove(itemId: string) {
    setPendingItemId(itemId);
    setError(null);
    try {
      const updated = await removeCartItem(actor, itemId);
      setCart(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    } finally {
      setPendingItemId(null);
    }
  }

  if (sessionStatus === "loading" || isLoading) {
    return <CartSkeleton />;
  }

  const items = cart?.items ?? [];
  const isEmpty = items.length === 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <Link href="/" className="inline-flex w-fit items-center gap-1 text-sm text-foreground hover:text-primary">
            <ArrowLeft className="h-4 w-4" />
            Seguir comprando
          </Link>
          <h1 className="text-2xl font-semibold text-foreground">Carrito</h1>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-success-container px-3 py-1 text-xs text-on-success-container">
          <Lock className="h-4 w-4" />
          Pago seguro con Stripe · SSL 256-bit
        </span>
      </div>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      <div
        className={
          isEmpty
            ? "mt-8"
            : "mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12"
        }
      >
        <section
          aria-label="Productos en tu carrito"
          className={
            isEmpty
              ? "liquid-glass mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-xl border border-border/80 bg-card/45 p-6"
              : "liquid-glass flex flex-col gap-4 rounded-xl border border-border/80 bg-card/45 p-6 lg:col-span-7"
          }
        >
          {!isEmpty && (
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Tu carrito</h2>
              <span className="font-mono text-xs tabular-nums text-muted-foreground">
                {items.length} {items.length === 1 ? "producto" : "productos"}
              </span>
            </div>
          )}

          {isEmpty ? (
            <div data-testid="cart-empty" className="flex flex-col items-center gap-4 py-2 text-center sm:gap-5">
              <div className="relative inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-on-primary-container sm:h-20 sm:w-20">
                <ShoppingCart className="h-7 w-7 sm:h-9 sm:w-9" aria-hidden="true" />
                <span className="absolute -right-1.5 -top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card font-mono text-xs tabular-nums text-muted-foreground sm:-right-2 sm:-top-2 sm:h-7 sm:w-7">
                  {items.length}
                </span>
              </div>

              <div className="flex max-w-lg flex-col gap-1.5">
                <h3 className="text-xl font-semibold text-foreground sm:text-2xl">Tu carrito está vacío</h3>
                <p className="text-sm text-muted-foreground sm:text-base">
                  <span className="sm:hidden">Aún no has agregado productos. Explora nuestras laptops, componentes y accesorios.</span>
                  <span className="hidden sm:inline">
                    Aún no has agregado productos. Explora nuestras laptops, componentes y periféricos con envío
                    rápido en Lima Metropolitana.
                  </span>
                </p>
              </div>

              <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row">
                <Link
                  href="/"
                  className="liquid-pill inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-95 sm:py-3"
                >
                  <Store className="h-[18px] w-[18px]" aria-hidden="true" />
                  Explorar catálogo
                </Link>
                <Link
                  href="/orders"
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-border bg-card/80 px-6 py-2.5 text-sm font-medium text-foreground hover:border-primary sm:py-3"
                >
                  <Receipt className="hidden h-[18px] w-[18px] sm:block" aria-hidden="true" />
                  Ver mis pedidos
                </Link>
              </div>

              <div className="hidden w-full grid-cols-3 gap-3 border-t border-border/50 pt-4 text-left sm:grid">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Truck className="h-[18px] w-[18px] text-on-primary-container" aria-hidden="true" />
                  <span>Envío en Lima 24h</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Store className="h-[18px] w-[18px] text-on-primary-container" aria-hidden="true" />
                  <span>Retiro gratis en tienda</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <ShieldCheck className="h-[18px] w-[18px] text-on-primary-container" aria-hidden="true" />
                  <span>Garantía oficial TechStore</span>
                </div>
              </div>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col gap-3 rounded-lg border border-border/60 bg-card/60 p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex-1">
                    <p className="font-medium text-foreground">{item.productName}</p>
                    <p className="mt-0.5 font-mono text-sm tabular-nums text-muted-foreground">
                      S/ {(item.unitPriceCents / 100).toFixed(2)} c/u
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="inline-flex items-center rounded-full border border-border bg-card px-1 py-0.5">
                      <button
                        type="button"
                        aria-label="Disminuir cantidad"
                        disabled={pendingItemId === item.id}
                        onClick={() => handleQuantityChange(item.id, item.quantity - 1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-foreground hover:bg-muted disabled:opacity-50"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center font-mono text-sm tabular-nums text-foreground">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        aria-label="Aumentar cantidad"
                        disabled={pendingItemId === item.id || item.quantity >= item.effectiveStock}
                        onClick={() => handleQuantityChange(item.id, item.quantity + 1)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-foreground hover:bg-muted disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>

                    <p className="w-24 text-right font-mono text-sm font-semibold tabular-nums text-foreground">
                      S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                    </p>

                    <button
                      type="button"
                      aria-label={`Eliminar ${item.productName}`}
                      onClick={() => handleRemove(item.id)}
                      disabled={pendingItemId === item.id}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-destructive hover:bg-destructive/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!isEmpty && cart && (
          <aside
            aria-label="Resumen del pedido"
            className="liquid-glass flex flex-col gap-5 rounded-xl border border-border/80 bg-card/45 p-6 lg:sticky lg:top-24 lg:col-span-5"
          >
            <h2 className="text-lg font-semibold text-foreground">Resumen del pedido</h2>

            {sessionStatus === "authenticated" && session?.accessToken && (
              <CouponInput cart={cart} accessToken={session.accessToken} onCartChange={setCart} />
            )}

            <div className="flex flex-col gap-2 border-t border-border/60 pt-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart.subtotalCents / 100).toFixed(2)}
                </span>
              </div>
              {cart.discountCents > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Descuento ({cart.couponCode})</span>
                  <span className="rounded-sm bg-success-container px-1.5 py-0.5 font-mono tabular-nums text-on-success-container">
                    - S/ {(cart.discountCents / 100).toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Valor de venta</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart.baseCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">IGV (18%)</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart.igvCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Delivery</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart.deliveryFeeCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex items-baseline justify-between border-t border-border/60 pt-2">
                <span className="text-base font-medium text-foreground">Total (IGV inc.)</span>
                <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
                  S/ {(cart.totalCents / 100).toFixed(2)}
                </span>
              </div>
            </div>

            <Link
              href="/checkout"
              className="liquid-pill inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              <ShoppingCart className="h-5 w-5" />
              Continuar al checkout
            </Link>
          </aside>
        )}
      </div>

      {!isLoading && isEmpty && (
        <div className="mt-2">
          <EmptyCartRecommendations actor={actor} />
        </div>
      )}
      {!isLoading && <CartSuggestions actor={actor} />}
    </div>
  );
}
