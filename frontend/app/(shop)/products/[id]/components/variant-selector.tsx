"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import type { ProductVariant } from "@/lib/api-client";
import { addCartItem } from "@/lib/cart-client";
import { Badge } from "@/components/ui/badge";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
import { useCartCount } from "@/lib/cart-count-context";

function formatAttributes(attributes: Record<string, string>): string {
  return Object.values(attributes).join(" · ");
}

type AddToCartStatus = { kind: "idle" } | { kind: "success" } | { kind: "error"; message: string };

// T037 — selector de variantes: muestra precio/stock de la variante elegida.
export function VariantSelector({ variants }: { variants: ProductVariant[] }) {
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

  function selectVariant(id: string) {
    setSelectedId(id);
    setQuantity(1);
    setAddStatus({ kind: "idle" });
  }

  async function handleAddToCart() {
    if (!session) return;
    setIsAdding(true);
    setAddStatus({ kind: "idle" });
    try {
      const updatedCart = await addCartItem(session.accessToken, selected.id, quantity);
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

  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {variants.map((variant) => (
          <button
            key={variant.id}
            type="button"
            onClick={() => selectVariant(variant.id)}
            aria-pressed={variant.id === selected.id}
            className={`rounded-md border px-3 py-2 text-sm ${
              variant.id === selected.id
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input text-foreground"
            }`}
          >
            {formatAttributes(variant.attributes)}
          </button>
        ))}
      </div>

      {(() => {
        const effectivePriceCents = selected.effectivePriceCents ?? selected.priceCents;
        const hasDiscount = effectivePriceCents < selected.priceCents;

        if (!hasDiscount) {
          return (
            <p className="mt-4 font-mono text-2xl font-semibold text-foreground">
              S/ {(selected.priceCents / 100).toFixed(2)}
            </p>
          );
        }

        return (
          <div className="mt-4 flex items-baseline gap-3">
            <span className="font-mono text-lg text-muted-foreground line-through">
              S/ {(selected.priceCents / 100).toFixed(2)}
            </span>
            <p className="font-mono text-2xl font-semibold text-destructive">
              S/ {(effectivePriceCents / 100).toFixed(2)}
            </p>
          </div>
        );
      })()}
      <Badge
        variant={
          getStockStatus(selected.effectiveStock ?? selected.stockQuantity) === "out"
            ? "destructive"
            : "outline"
        }
        className={`mt-1 ${
          getStockStatus(selected.effectiveStock ?? selected.stockQuantity) === "available"
            ? "text-success border-success/30"
            : getStockStatus(selected.effectiveStock ?? selected.stockQuantity) === "low"
              ? "text-warning border-warning/30"
              : ""
        }`}
      >
        {STOCK_STATUS_LABEL[getStockStatus(selected.effectiveStock ?? selected.stockQuantity)]}
      </Badge>

      <div className="mt-4 flex items-center gap-3">
        <label htmlFor="quantity" className="text-sm text-muted-foreground">
          Cantidad
        </label>
        <input
          id="quantity"
          type="number"
          min={1}
          max={selected.stockQuantity || 1}
          value={quantity}
          disabled={selected.stockQuantity === 0}
          onChange={(e) => {
            const value = Number(e.target.value);
            const max = selected.stockQuantity || 1;
            setQuantity(Math.min(Math.max(value, 1), max));
          }}
          className="w-20 rounded-md border border-input bg-transparent px-3 py-2 text-sm text-foreground disabled:opacity-50"
        />
      </div>

      {sessionStatus !== "authenticated" ? (
        <Link
          href="/api/auth/signin"
          className="mt-4 inline-block rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Inicia sesión para agregar al carrito
        </Link>
      ) : (
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={selected.stockQuantity === 0 || isAdding}
          className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {isAdding ? "Agregando..." : "Agregar al carrito"}
        </button>
      )}

      {addStatus.kind === "success" && (
        <p className="mt-2 text-sm text-success">
          Agregado al carrito.{" "}
          <Link href="/cart" className="underline">
            Ver carrito
          </Link>
        </p>
      )}
      {addStatus.kind === "error" && (
        <p className="mt-2 text-sm text-destructive">{addStatus.message}</p>
      )}
    </div>
  );
}
