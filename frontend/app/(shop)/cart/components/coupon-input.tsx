"use client";

import { useState } from "react";
import { applyCoupon, removeCoupon, type CartView } from "@/lib/cart-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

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
      <div className="mt-6 flex items-center justify-between rounded-md border border-input px-4 py-3">
        <div>
          <p className="text-sm font-medium text-foreground">
            Cupón aplicado: {cart.couponCode}
          </p>
          <p className="mt-1 text-sm text-muted-foreground font-mono">
            Descuento: S/ {(cart.discountCents / 100).toFixed(2)}
          </p>
        </div>
        <Button
          type="button"
          variant="link"
          data-testid="coupon-remove"
          onClick={handleRemove}
          disabled={isSubmitting}
          className="text-destructive"
        >
          Quitar cupón
        </Button>
        {error && <p className="mt-1 text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mt-6">
      <label htmlFor="coupon-code" className="block text-sm font-medium text-foreground">
        Código de cupón
      </label>
      <div className="mt-2 flex gap-2">
        <Input
          id="coupon-code"
          type="text"
          data-testid="coupon-code-input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={isSubmitting}
          placeholder="Ingresa tu código"
          className="flex-1"
        />
        <Button
          type="button"
          data-testid="coupon-apply"
          onClick={handleApply}
          disabled={isSubmitting || !code.trim()}
        >
          Aplicar
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
    </div>
  );
}
