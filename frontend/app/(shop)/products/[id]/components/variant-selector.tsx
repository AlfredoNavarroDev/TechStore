"use client";

import { useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingCart } from "lucide-react";
import { useSession } from "next-auth/react";
import type { ProductVariant } from "@/lib/api-client";
import { addCartItem, type CartActor } from "@/lib/cart-client";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
import { useCartCount } from "@/lib/cart-count-context";
import { WishlistHeartButton } from "@/components/wishlist-heart-button";
import { cn } from "@/lib/utils";

function formatAttributes(attributes: Record<string, string>): string {
  return Object.values(attributes).join(" · ");
}

type AddToCartStatus = { kind: "idle" } | { kind: "success" } | { kind: "error"; message: string };

// T037 — selector de variantes: muestra precio/stock de la variante elegida.
export function VariantSelector({
  variants,
  productName,
}: {
  variants: ProductVariant[];
  productName: string;
}) {
  const { data: session, status: sessionStatus } = useSession();
  const [selectedId, setSelectedId] = useState(variants[0]?.id);
  const [quantity, setQuantity] = useState(1);
  const [isAdding, setIsAdding] = useState(false);
  const [addStatus, setAddStatus] = useState<AddToCartStatus>({ kind: "idle" });
  const { setCount } = useCartCount();
  const selected = variants.find((v) => v.id === selectedId) ?? variants[0];

  if (!selected) {
    return null;
  }

  const availableStock = selected.effectiveStock ?? selected.stockQuantity;

  function selectVariant(id: string) {
    setSelectedId(id);
    setQuantity(1);
    setAddStatus({ kind: "idle" });
  }

  async function handleAddToCart() {
    setIsAdding(true);
    setAddStatus({ kind: "idle" });
    try {
      const actor: CartActor = session
        ? { accessToken: session.accessToken }
        : {};
      const updatedCart = await addCartItem(actor, selected.id, quantity);
      setCount(updatedCart.items.reduce((sum, item) => sum + item.quantity, 0));
      setAddStatus({ kind: "success" });
    } catch (err) {
      setAddStatus({
        kind: "error",
        message: err instanceof Error ? err.message : "No se pudo agregar el producto al carrito.",
      });
    } finally {
      setIsAdding(false);
    }
  }

  const effectivePriceCents = selected.effectivePriceCents ?? selected.priceCents;
  const hasDiscount = effectivePriceCents < selected.priceCents;
  const stockStatus = getStockStatus(availableStock);

  return (
    <div className="flex flex-col gap-4 border-t border-border/60 pt-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-mono text-3xl font-semibold tabular-nums text-foreground">
            S/ {(effectivePriceCents / 100).toFixed(2)}
          </span>
          {hasDiscount && (
            <span className="font-mono text-sm tabular-nums text-muted-foreground line-through">
              S/ {(selected.priceCents / 100).toFixed(2)}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              "inline-flex w-fit items-center gap-1 rounded-sm px-2 py-0.5 text-xs",
              stockStatus === "out"
                ? "bg-destructive/10 text-destructive"
                : stockStatus === "low"
                  ? "bg-warning-container text-on-warning-container"
                  : "bg-success-container text-on-success-container",
            )}
          >
            <span>{STOCK_STATUS_LABEL[stockStatus]}</span>
            <span>· {availableStock} unidades</span>
          </span>
          <span className="text-xs text-muted-foreground">Incluye IGV (18%)</span>
        </div>
      </div>

      {variants.length > 1 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-foreground">Opciones</span>
          <div className="grid grid-cols-2 gap-2">
            {variants.map((variant) => (
              <button
                key={variant.id}
                type="button"
                onClick={() => selectVariant(variant.id)}
                aria-pressed={variant.id === selected.id}
                className={cn(
                  "flex flex-col gap-0.5 rounded-lg border p-3 text-left transition-colors",
                  variant.id === selected.id
                    ? "border-2 border-primary bg-primary-container/70 text-on-primary-container"
                    : "border-border bg-card/60 text-foreground hover:border-primary",
                )}
              >
                <span className="text-sm font-medium">{formatAttributes(variant.attributes)}</span>
                <span className="font-mono text-xs tabular-nums">
                  S/ {((variant.effectivePriceCents ?? variant.priceCents) / 100).toFixed(2)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex items-center self-start rounded-full border border-border bg-card/75 px-1 py-1">
          <button
            type="button"
            aria-label="Disminuir cantidad"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            disabled={availableStock === 0}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-muted disabled:opacity-50"
          >
            <Minus className="h-[18px] w-[18px]" />
          </button>
          <span className="w-10 text-center font-mono text-sm tabular-nums text-foreground">{quantity}</span>
          <button
            type="button"
            aria-label="Aumentar cantidad"
            onClick={() => setQuantity((q) => Math.min(availableStock || 1, q + 1))}
            disabled={availableStock === 0}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-muted disabled:opacity-50"
          >
            <Plus className="h-[18px] w-[18px]" />
          </button>
        </div>

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={availableStock === 0 || isAdding || sessionStatus === "loading"}
          className="liquid-pill inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <ShoppingCart className="h-5 w-5" />
          {isAdding ? "Agregando..." : "Agregar al carrito"}
        </button>

        <WishlistHeartButton
          productVariantId={selected.id}
          productName={productName}
          className="h-11 w-11 self-start sm:self-auto"
        />
      </div>

      {addStatus.kind === "success" && (
        <p className="text-sm text-on-success-container">
          Agregado al carrito.{" "}
          <Link href="/cart" className="font-medium underline">
            Ver carrito
          </Link>
        </p>
      )}
      {addStatus.kind === "error" && <p className="text-sm text-destructive">{addStatus.message}</p>}
    </div>
  );
}
