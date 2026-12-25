"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { getRecentlyViewed, clearRecentlyViewed } from "@/lib/recommendations-client";
import type { Product } from "@/lib/api-client";
import type { CartActor } from "@/lib/cart-client";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
import { WishlistHeartButton } from "@/components/wishlist-heart-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductRowSkeleton } from "@/components/list-skeletons";
import { cn } from "@/lib/utils";

// "Productos vistos" de un producto — misma regla de variante más barata
// que components/product-card.tsx (effectivePriceCents con fallback).
function cheapestVariant(product: Product) {
  if (product.variants.length === 0) return null;
  return product.variants.reduce((min, v) =>
    (v.effectivePriceCents ?? v.priceCents) < (min.effectivePriceCents ?? min.priceCents) ? v : min,
  );
}

// Pestaña "Historial" de Mi Perfil (mockup historial_techstore_*) — lee
// GET /recommendations/recent, que reusa la misma señal Redis que ya
// alimenta "Recomendado para ti" (RecommendationsService.recordView), pero
// devuelve los productos vistos tal cual en vez de derivados.
export function HistorialTab({ accessToken }: { accessToken: string | null }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const actor: CartActor = accessToken ? { accessToken } : {};
    getRecentlyViewed(actor).then((data) => {
      if (!cancelled) setProducts(data);
    });
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  async function handleClear() {
    if (!accessToken) return;
    setIsClearing(true);
    try {
      await clearRecentlyViewed({ accessToken });
      setProducts([]);
    } finally {
      setIsClearing(false);
    }
  }

  if (products === null) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-24" />
        </div>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <ProductRowSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">Historial</h2>
        {products.length > 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="rounded-full"
            onClick={handleClear}
            disabled={isClearing}
          >
            {isClearing ? "Limpiando..." : "Limpiar historial"}
          </Button>
        )}
      </div>

      {products.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no visitaste productos.</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {products.map((product) => {
            const variant = cheapestVariant(product);
            if (!variant) return null;
            const priceCents = variant.effectivePriceCents ?? variant.priceCents;
            const stockStatus = getStockStatus(variant.effectiveStock ?? variant.stockQuantity);
            const isOut = stockStatus === "out";
            const thumbnail = product.images[0];
            return (
              <li
                key={product.id}
                className="liquid-glass flex gap-4 rounded-xl border border-border/80 bg-card/45 p-4"
              >
                <Link
                  href={`/products/${product.id}`}
                  className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted"
                >
                  {thumbnail ? (
                    <Image
                      src={thumbnail.url}
                      alt={product.name}
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                      Sin foto
                    </div>
                  )}
                </Link>
                <div className="flex flex-1 flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/products/${product.id}`}
                      className="font-semibold text-foreground hover:text-primary"
                    >
                      {product.name}
                    </Link>
                    <WishlistHeartButton
                      productVariantId={variant.id}
                      productName={product.name}
                      className="h-8 w-8 shrink-0"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                      S/ {(priceCents / 100).toFixed(2)}
                    </span>
                    <span
                      className={cn(
                        "rounded-sm px-1.5 py-0.5 text-xs",
                        isOut
                          ? "bg-destructive/10 text-destructive"
                          : stockStatus === "low"
                            ? "bg-warning-container text-on-warning-container"
                            : "bg-success-container text-on-success-container",
                      )}
                    >
                      {STOCK_STATUS_LABEL[stockStatus]}
                    </span>
                  </div>
                  <Button asChild size="sm" variant="outline" className="mt-auto w-fit rounded-full">
                    <Link href={`/products/${product.id}`}>Ver producto</Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
