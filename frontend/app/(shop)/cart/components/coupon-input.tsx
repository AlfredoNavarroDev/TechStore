"use client";

import { useState } from "react";
import { applyCoupon, removeCoupon, type CartView } from "@/lib/cart-client";

// T091 — campo de código de cupón en el carrito (US6). Aplicar/quitar persiste
// server-side (Cart.couponCode), por lo que checkout solo necesita leer el
// CartView resultante, sin su propia UI de aplicar/quitar.
interface CouponInputProps {
  cart: CartView;
  accessToken: string;
  onCartChange: (cart: CartView) => void;
}

export default function CouponInput({ cart, accessToken, onCartChange }: CouponInputProps) {
  const [code, setCode] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleApply() {
    const trimmed = code.trim();
    if (!trimmed) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const updated = await applyCoupon(accessToken, trimmed);
      onCartChange(updated);
      setCode("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo aplicar el cupón.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRemove() {
    setIsSubmitting(true);
    setError(null);
    try {
      const updated = await removeCoupon(accessToken);
      onCartChange(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo quitar el cupón.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (cart.couponCode) {
    return (
      <div className="mt-6 flex items-center justify-between rounded-md border border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <div>
          <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">
            Cupón aplicado: {cart.couponCode}
          </p>
          <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
            Descuento: S/ {(cart.discountCents / 100).toFixed(2)}
          </p>
        </div>
        <button
          type="button"
          data-testid="coupon-remove"
          onClick={handleRemove}
          disabled={isSubmitting}
          className="text-sm text-red-600 disabled:opacity-50 dark:text-red-500"
        >
          Quitar cupón
        </button>
        {error && <p className="mt-1 text-sm text-red-600 dark:text-red-500">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mt-6">
      <label
        htmlFor="coupon-code"
        className="block text-sm font-medium text-zinc-900 dark:text-zinc-50"
      >
        Código de cupón
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="coupon-code"
          type="text"
          data-testid="coupon-code-input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={isSubmitting}
          placeholder="Ingresa tu código"
          className="flex-1 rounded-md border border-zinc-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
        <button
          type="button"
          data-testid="coupon-apply"
          onClick={handleApply}
          disabled={isSubmitting || !code.trim()}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          Aplicar
        </button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600 dark:text-red-500">{error}</p>}
    </div>
  );
}
