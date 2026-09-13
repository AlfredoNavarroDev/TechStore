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
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { Card, CardContent } from "@/components/ui/card";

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
        <p className="text-sm text-muted-foreground">Cargando carrito...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Carrito</h1>
        <p className="mt-4 text-sm text-muted-foreground">Inicia sesión para ver tu carrito.</p>
        <Button asChild className="mt-4">
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  const items = cart?.items ?? [];
  const isEmpty = items.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Carrito</h1>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {isEmpty ? (
        <p data-testid="cart-empty" className="mt-10 text-sm text-muted-foreground">
          Tu carrito está vacío.
        </p>
      ) : (
        <ul className="mt-8 divide-y divide-border">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-4 py-4">
              <div className="flex-1">
                <p className="font-medium text-foreground">{item.productName}</p>
                <p className="mt-1 font-mono text-sm text-muted-foreground">
                  S/ {(item.unitPriceCents / 100).toFixed(2)} c/u
                </p>
              </div>

              <Input
                type="number"
                min={1}
                max={item.effectiveStock}
                value={item.quantity}
                disabled={pendingItemId === item.id}
                onChange={(e) => handleQuantityChange(item.id, Number(e.target.value))}
                className="w-16"
              />

              <p className="w-24 text-right font-mono text-sm font-semibold text-foreground">
                S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
              </p>

              <Button
                type="button"
                variant="link"
                className="text-destructive"
                onClick={() => handleRemove(item.id)}
                disabled={pendingItemId === item.id}
              >
                Eliminar
              </Button>
            </li>
          ))}
        </ul>
      )}

      {!isEmpty && cart && (
        <>
          <CouponInput cart={cart} accessToken={session.accessToken} onCartChange={setCart} />

          <Card className="mt-6">
            <CardContent className="p-4">
              {cart.discountCents > 0 && (
                <div className="space-y-1 font-mono text-sm text-muted-foreground">
                  <p>Subtotal: S/ {(cart.subtotalCents / 100).toFixed(2)}</p>
                  <p>Descuento: - S/ {(cart.discountCents / 100).toFixed(2)}</p>
                </div>
              )}
              <Separator className="my-3" />
              <div className="flex items-center justify-between">
                <p className="font-mono text-lg font-semibold text-foreground">
                  Total: S/ {((cart.subtotalCents - cart.discountCents) / 100).toFixed(2)}
                </p>
                <Button asChild>
                  <Link href="/checkout">Continuar al checkout</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
