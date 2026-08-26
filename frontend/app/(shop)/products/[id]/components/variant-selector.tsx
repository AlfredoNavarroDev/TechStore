"use client";

import { useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import type { ProductVariant } from "@/lib/api-client";
import { addCartItem } from "@/lib/cart-client";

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
      await addCartItem(session.accessToken, selected.id, quantity);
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
                ? "border-zinc-900 bg-zinc-900 text-white dark:border-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
                : "border-zinc-300 text-zinc-900 dark:border-zinc-700 dark:text-zinc-50"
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
            <p className="mt-4 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
              S/ {(selected.priceCents / 100).toFixed(2)}
            </p>
          );
        }

        return (
          <div className="mt-4 flex items-baseline gap-3">
            <span className="text-lg text-zinc-400 line-through dark:text-zinc-500">
              S/ {(selected.priceCents / 100).toFixed(2)}
            </span>
            <p className="text-2xl font-semibold text-red-600 dark:text-red-500">
              S/ {(effectivePriceCents / 100).toFixed(2)}
            </p>
          </div>
        );
      })()}
      <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
        {selected.stockQuantity > 0
          ? `${selected.stockQuantity} en stock`
          : "Sin stock"}
      </p>

      <div className="mt-4 flex items-center gap-3">
        <label htmlFor="quantity" className="text-sm text-zinc-600 dark:text-zinc-400">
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
          className="w-20 rounded-md border border-zinc-300 px-3 py-2 text-sm disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
        />
      </div>

      {sessionStatus !== "authenticated" ? (
        <Link
          href="/api/auth/signin"
          className="mt-4 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
        >
          Inicia sesión para agregar al carrito
        </Link>
      ) : (
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={selected.stockQuantity === 0 || isAdding}
          className="mt-4 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          {isAdding ? "Agregando..." : "Agregar al carrito"}
        </button>
      )}

      {addStatus.kind === "success" && (
        <p className="mt-2 text-sm text-green-600 dark:text-green-500">
          Agregado al carrito.{" "}
          <Link href="/cart" className="underline">
            Ver carrito
          </Link>
        </p>
      )}
      {addStatus.kind === "error" && (
        <p className="mt-2 text-sm text-red-600 dark:text-red-500">{addStatus.message}</p>
      )}
    </div>
  );
}
