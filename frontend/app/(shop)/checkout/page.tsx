"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSession } from "next-auth/react";
import { getCart, type CartView } from "@/lib/cart-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

// Leaflet toca window/document al importarse — debe cargar solo en cliente
// (research.md §11). Import a nivel de módulo para que next/dynamic preloadee.
const DeliveryMap = dynamic(() => import("./components/delivery-map"), {
  ssr: false,
  loading: () => (
    <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">Cargando mapa...</p>
  ),
});

interface DeliveryAddress {
  formattedAddress: string;
  latitude: number;
  longitude: number;
}

// T059 — checkout DELIVERY-only por ahora: PICKUP requiere pickupLocationId y
// aún no hay endpoint público para listar ubicaciones de retiro (T070).
export default function CheckoutPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cart, setCart] = useState<CartView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [address, setAddress] = useState<DeliveryAddress | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStatus !== "authenticated") {
      const timeoutId = setTimeout(() => setIsLoading(false), 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getCart(session.accessToken)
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
          fulfillmentType: "DELIVERY",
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
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando checkout...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Checkout</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para continuar con tu compra.
        </p>
        <Link
          href="/api/auth/signin"
          className="mt-4 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }

  const items = cart?.items ?? [];
  const isEmpty = items.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Checkout</h1>

      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty ? (
        <div data-testid="checkout-empty" className="mt-10">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Tu carrito está vacío.</p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
          >
            Ir al catálogo
          </Link>
        </div>
      ) : (
        <>
          <ul className="mt-8 divide-y divide-zinc-200 dark:divide-zinc-800">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-4 py-4">
                <div className="flex-1">
                  <p className="font-medium text-zinc-900 dark:text-zinc-50">
                    {item.productName}
                  </p>
                  <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    Cantidad: {item.quantity}
                  </p>
                </div>
                <p className="w-24 text-right text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                  S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                </p>
              </li>
            ))}
          </ul>

          <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            {cart!.discountCents > 0 ? (
              <div className="space-y-1">
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Subtotal: S/ {(cart!.subtotalCents / 100).toFixed(2)}
                </p>
                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                  Descuento ({cart!.couponCode}): - S/ {(cart!.discountCents / 100).toFixed(2)}
                </p>
                <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                  Total: S/ {((cart!.subtotalCents - cart!.discountCents) / 100).toFixed(2)}
                </p>
              </div>
            ) : (
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Subtotal: S/ {(cart!.subtotalCents / 100).toFixed(2)}
              </p>
            )}
          </div>

          <DeliveryMap onAddressChange={setAddress} />

          {submitError && (
            <p className="mt-4 text-sm text-red-600 dark:text-red-500">{submitError}</p>
          )}

          <button
            type="button"
            data-testid="checkout-submit"
            onClick={handleSubmit}
            disabled={!address || isSubmitting}
            className="mt-6 w-full rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
          >
            {isSubmitting ? "Procesando..." : "Pagar con Stripe"}
          </button>
        </>
      )}
    </div>
  );
}
