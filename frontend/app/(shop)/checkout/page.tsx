"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  BookmarkCheck,
  Lock,
  LogIn,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UserPlus,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { getCart, type CartActor, type CartView } from "@/lib/cart-client";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

function CheckoutSkeleton() {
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
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="liquid-glass flex flex-col gap-4 rounded-xl border border-border/80 bg-card/45 p-6">
            <Skeleton className="h-5 w-32" />
            {Array.from({ length: 2 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full rounded-lg" />
            ))}
          </div>
          <div className="liquid-glass flex flex-col gap-4 rounded-xl border border-border/80 bg-card/45 p-6">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-64 w-full rounded-lg" />
          </div>
        </div>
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

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

// Leaflet toca window/document al importarse — debe cargar solo en cliente
// (research.md §11). Import a nivel de módulo para que next/dynamic preloadee.
const DeliveryMap = dynamic(() => import("./components/delivery-map"), {
  ssr: false,
  loading: () => <Skeleton className="mt-6 h-64 w-full rounded-lg" />,
});

interface DeliveryAddress {
  formattedAddress: string;
  latitude: number;
  longitude: number;
}

// T059 — checkout 100% delivery (no existe más la opción de retiro en tienda).
export default function CheckoutPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cart, setCart] = useState<CartView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [address, setAddress] = useState<DeliveryAddress | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStatus === "loading") return;
    const actor: CartActor =
      sessionStatus === "authenticated" && session?.accessToken
        ? { accessToken: session.accessToken }
        : {};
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
  }, [sessionStatus, session]);

  async function handleSubmit() {
    if (!session || !address) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch(`${API_URL}/checkout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          deliveryAddress: address,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? `No se pudo iniciar el pago (${res.status}).`);
      }
      const data = (await res.json()) as { checkoutUrl: string };
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "No se pudo iniciar el pago.");
      setIsSubmitting(false);
    }
  }

  if (sessionStatus === "loading" || isLoading) {
    return <CheckoutSkeleton />;
  }

  if (sessionStatus !== "authenticated") {
    const guestItems = cart?.items ?? [];
    const guestTotal = cart ? cart.totalCents : 0;

    return (
      <div className="mx-auto w-full max-w-7xl px-6 py-10">
        <nav aria-label="Progreso de compra" className="flex flex-wrap items-center gap-2 text-xs">
          <Link
            href="/cart"
            className="inline-flex items-center gap-1.5 rounded-full bg-success-container px-3 py-1 text-on-success-container"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            1. Carrito
          </Link>
          <span className="text-muted-foreground">›</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-primary">
            <Lock className="h-3.5 w-3.5" />
            2. Iniciar sesión
          </span>
          <span className="text-muted-foreground">›</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-muted-foreground">
            3. Envío y Pago
          </span>
        </nav>

        <div className="mt-6 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <section
            aria-label="Inicia sesión para continuar con tu compra"
            className="liquid-glass flex flex-col gap-5 rounded-xl border border-border/80 bg-card/50 p-8 lg:col-span-7"
          >
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary-container px-3 py-1 text-xs text-on-primary-container">
              <ShoppingBag className="h-3.5 w-3.5" />
              Checkout
            </span>

            <div className="flex flex-col gap-2">
              <h1 className="text-2xl font-semibold text-foreground">
                Inicia sesión para continuar con tu compra.
              </h1>
              <p className="text-sm text-muted-foreground">
                {guestItems.length > 0
                  ? `Guardamos los ${guestItems.length} producto${guestItems.length === 1 ? "" : "s"} de tu carrito. Accede con tu cuenta para elegir tu dirección de envío, aplicar cupones y pagar de forma segura.`
                  : "Accede con tu cuenta para elegir tu dirección de envío, aplicar cupones y pagar de forma segura."}
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                href="/login?callbackUrl=/checkout"
                className="liquid-pill inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-95"
              >
                <LogIn className="h-4 w-4" />
                Iniciar sesión
              </Link>
              <Link
                href="/register?callbackUrl=/checkout"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-border bg-card/80 px-6 py-3 text-sm font-medium text-foreground hover:border-primary"
              >
                <UserPlus className="h-4 w-4" />
                Crear cuenta
              </Link>
            </div>

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-border/60" />
              <span className="text-xs text-muted-foreground">o continúa rápido con</span>
              <span className="h-px flex-1 bg-border/60" />
            </div>

            <Link
              href="/login?callbackUrl=/checkout"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border bg-card/75 px-4 py-2.5 text-sm font-medium text-foreground hover:border-primary"
            >
              <span className="text-sm font-semibold text-primary">G</span>
              Continuar con Google
            </Link>

            <div className="grid grid-cols-1 gap-3 border-t border-border/60 pt-4 sm:grid-cols-3">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <BookmarkCheck className="h-4 w-4 text-primary" />
                Carrito guardado
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" />
                Pago con Stripe
              </div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Truck className="h-4 w-4 text-primary" />
                Seguimiento en vivo
              </div>
            </div>
          </section>

          <aside
            aria-label="Resumen de tu carrito"
            className="liquid-glass flex flex-col gap-5 rounded-xl border border-border/80 bg-card/45 p-6 lg:sticky lg:top-24 lg:col-span-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-foreground">Tu carrito guardado</h2>
              {guestItems.length > 0 && (
                <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs tabular-nums text-foreground">
                  {guestItems.length} producto{guestItems.length === 1 ? "" : "s"}
                </span>
              )}
            </div>

            {guestItems.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tu carrito está vacío.</p>
            ) : (
              <>
                <ul className="flex flex-col divide-y divide-border/40">
                  {guestItems.map((item) => (
                    <li key={item.id} className="flex items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-foreground">{item.productName}</p>
                        <p className="mt-0.5 font-mono text-xs tabular-nums text-muted-foreground">
                          Cantidad: {item.quantity}
                        </p>
                      </div>
                      <p className="font-mono text-sm tabular-nums text-foreground">
                        S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                      </p>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-col gap-2 border-t border-border/60 pt-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span className="font-mono tabular-nums text-foreground">
                      S/ {(cart!.subtotalCents / 100).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">Delivery</span>
                    <span className="font-mono tabular-nums text-foreground">
                      S/ {(cart!.deliveryFeeCents / 100).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-muted-foreground">IGV (18%, incl.)</span>
                    <span className="font-mono tabular-nums text-foreground">
                      S/ {(cart!.igvCents / 100).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between border-t border-border/60 pt-2">
                    <span className="text-base font-medium text-foreground">Total estimado</span>
                    <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
                      S/ {(guestTotal / 100).toFixed(2)}
                    </span>
                  </div>
                </div>

                <Link
                  href="/cart"
                  className="text-center text-xs font-medium text-primary hover:underline"
                >
                  ← Volver a editar el carrito
                </Link>
              </>
            )}
          </aside>
        </div>
      </div>
    );
  }

  const items = cart?.items ?? [];
  const isEmpty = items.length === 0;
  const total = cart ? cart.totalCents : 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <Link href="/cart" className="inline-flex w-fit items-center gap-1 text-sm text-foreground hover:text-primary">
            <ArrowLeft className="h-4 w-4" />
            Volver al carrito
          </Link>
          <h1 className="text-2xl font-semibold text-foreground">Checkout</h1>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-success-container px-3 py-1 text-xs text-on-success-container">
          <Lock className="h-4 w-4" />
          Pago seguro con Stripe · SSL 256-bit
        </span>
      </div>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {isEmpty ? (
        <div data-testid="checkout-empty" className="mt-10">
          <p className="text-sm text-muted-foreground">Tu carrito está vacío.</p>
          <Button asChild className="liquid-pill mt-4 rounded-full">
            <Link href="/">Ir al catálogo</Link>
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <section
              aria-label="Productos en tu pedido"
              className="liquid-glass flex flex-col gap-4 rounded-xl border border-border/80 bg-card/45 p-6"
            >
              <h2 className="text-lg font-semibold text-foreground">1. Tu carrito</h2>
              <ul className="flex flex-col gap-3">
                {items.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-4 rounded-lg border border-border/60 bg-card/60 p-4"
                  >
                    <div className="flex-1">
                      <p className="font-medium text-foreground">{item.productName}</p>
                      <p className="mt-1 text-sm text-muted-foreground">Cantidad: {item.quantity}</p>
                    </div>
                    <p className="w-24 text-right font-mono text-sm font-semibold tabular-nums text-foreground">
                      S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            <section
              aria-label="Entrega a domicilio"
              className="liquid-glass flex flex-col gap-4 rounded-xl border border-border/80 bg-card/45 p-6"
            >
              <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <Truck className="h-5 w-5 text-primary" />
                2. Entrega a domicilio
              </h2>
              <DeliveryMap onAddressChange={setAddress} />
            </section>
          </div>

          <aside
            aria-label="Resumen del pedido"
            className="liquid-glass flex flex-col gap-5 rounded-xl border border-border/80 bg-card/45 p-6 lg:sticky lg:top-24 lg:col-span-5"
          >
            <h2 className="text-lg font-semibold text-foreground">Resumen del pedido</h2>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart!.subtotalCents / 100).toFixed(2)}
                </span>
              </div>
              {cart!.discountCents > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Descuento ({cart!.couponCode})</span>
                  <span className="rounded-sm bg-success-container px-1.5 py-0.5 font-mono tabular-nums text-on-success-container">
                    - S/ {(cart!.discountCents / 100).toFixed(2)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Valor de venta</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart!.baseCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">IGV (18%)</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart!.igvCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Delivery</span>
                <span className="font-mono tabular-nums text-foreground">
                  S/ {(cart!.deliveryFeeCents / 100).toFixed(2)}
                </span>
              </div>
              <div className="flex items-baseline justify-between border-t border-border/60 pt-2">
                <span className="text-base font-medium text-foreground">Total (IGV inc.)</span>
                <span className="font-mono text-xl font-semibold tabular-nums text-foreground">
                  S/ {(total / 100).toFixed(2)}
                </span>
              </div>
            </div>

            {submitError && <p className="text-sm text-destructive">{submitError}</p>}

            <button
              type="button"
              data-testid="checkout-submit"
              onClick={handleSubmit}
              disabled={!address || isSubmitting}
              className="liquid-pill inline-flex items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Lock className="h-5 w-5" />
              {isSubmitting ? "Procesando..." : `Pagar S/ ${(total / 100).toFixed(2)}`}
            </button>

            <p className="text-center text-xs text-muted-foreground">
              Al confirmar aceptas los términos de TechStore Perú y recibirás tu boleta electrónica.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
