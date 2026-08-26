"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getCart,
  removeCartItem,
  updateCartItem,
  type CartView,
} from "@/lib/cart-client";
import CouponInput from "./components/coupon-input";

// Carrito autenticado (Postgres). El invitado (Redis/header) queda fuera de este alcance
// porque el checkout exige login de todas formas.
export default function CartPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cart, setCart] = useState<CartView | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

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

  async function handleQuantityChange(itemId: string, quantity: number) {
    if (!session || quantity < 1) return;
    setPendingItemId(itemId);
    setError(null);
    try {
      const updated = await updateCartItem(session.accessToken, itemId, quantity);
      setCart(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la cantidad.");
    } finally {
      setPendingItemId(null);
    }
  }

  async function handleRemove(itemId: string) {
    if (!session) return;
    setPendingItemId(itemId);
    setError(null);
    try {
      const updated = await removeCartItem(session.accessToken, itemId);
      setCart(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    } finally {
      setPendingItemId(null);
    }
  }

  if (sessionStatus === "loading" || isLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando carrito...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Carrito</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para ver tu carrito.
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
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Carrito</h1>

      {error && (
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">{error}</p>
      )}

      {isEmpty ? (
        <p
          data-testid="cart-empty"
          className="mt-10 text-sm text-zinc-500 dark:text-zinc-400"
        >
          Tu carrito está vacío.
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-zinc-200 dark:divide-zinc-800">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 py-4">
              <div className="flex-1">
                <p className="font-medium text-zinc-900 dark:text-zinc-50">
                  {item.productName}
                </p>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                  S/ {(item.unitPriceCents / 100).toFixed(2)} c/u
                </p>
              </div>

              <input
                type="number"
                min={1}
                max={item.effectiveStock}
                value={item.quantity}
                disabled={pendingItemId === item.id}
                onChange={(e) =>
                  handleQuantityChange(item.id, Number(e.target.value))
                }
                className="w-16 rounded-md border border-zinc-300 px-2 py-1 text-sm disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />

              <p className="w-24 text-right text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
              </p>

              <button
                type="button"
                onClick={() => handleRemove(item.id)}
                disabled={pendingItemId === item.id}
                className="text-sm text-red-600 disabled:opacity-50 dark:text-red-500"
              >
                Eliminar
              </button>
            </li>
          ))}
        </ul>
      )}

      {!isEmpty && cart && (
        <>
          <CouponInput cart={cart} accessToken={session.accessToken} onCartChange={setCart} />

          <div className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            {cart.discountCents > 0 && (
              <div className="space-y-1 text-sm text-zinc-500 dark:text-zinc-400">
                <p>Subtotal: S/ {(cart.subtotalCents / 100).toFixed(2)}</p>
                <p>Descuento: - S/ {(cart.discountCents / 100).toFixed(2)}</p>
              </div>
            )}
            <div className="mt-2 flex items-center justify-between">
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
                Total: S/ {((cart.subtotalCents - cart.discountCents) / 100).toFixed(2)}
              </p>
              <Link
                href="/checkout"
                className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
              >
                Continuar al checkout
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
