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
      <div className="flex flex-col gap-2 border-t border-border/60 pt-4">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex w-fit items-center gap-1 rounded-sm bg-success-container px-1.5 py-0.5 text-xs text-on-success-container">
            Cupón {cart.couponCode} aplicado (-S/ {(cart.discountCents / 100).toFixed(2)})
          </span>
          <Button
            type="button"
            variant="link"
            data-testid="coupon-remove"
            onClick={handleRemove}
            disabled={isSubmitting}
            className="h-auto p-0 text-destructive"
          >
            Quitar
          </Button>
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="coupon-code" className="text-sm font-medium text-foreground">
        Código de cupón
      </label>
      <div className="flex gap-2">
        <Input
          id="coupon-code"
          type="text"
          data-testid="coupon-code-input"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={isSubmitting}
          placeholder="TECH10"
          className="flex-1 rounded-xl bg-card/75 font-mono uppercase"
        />
        <Button
          type="button"
          data-testid="coupon-apply"
          onClick={handleApply}
          disabled={isSubmitting || !code.trim()}
          className="rounded-full border border-primary bg-primary-container text-on-primary-container hover:opacity-90"
        >
          Aplicar
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
