"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { CartActor } from "@/lib/cart-client";
import { getForYouProducts } from "@/lib/recommendations-client";
import type { Product } from "@/lib/api-client";

// Solo se usa dentro del estado de carrito vacío — "para ti" en vez de
// /cart/suggestions porque este último se basa en el contenido del carrito,
// que acá no existe.
export function EmptyCartRecommendations({ actor }: { actor: CartActor }) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    getForYouProducts(actor, 3).then((data) => {
      if (!cancelled) setProducts(data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(actor)]);

  if (products.length === 0) return null;

  return (
    <section aria-label="Recomendados para ti" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="whitespace-nowrap text-lg font-semibold text-foreground">Recomendados para ti</h2>
        <Link href="/" className="shrink-0 whitespace-nowrap text-sm text-on-primary-container hover:underline">
          <span className="sm:hidden">Ver todo →</span>
          <span className="hidden sm:inline">Ver todo el catálogo →</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {products.map((product) => {
          const thumbnail = product.images[0];
          const cheapestVariant = product.variants.length
            ? product.variants.reduce((min, v) =>
                (v.effectivePriceCents ?? v.priceCents) < (min.effectivePriceCents ?? min.priceCents)
                  ? v
                  : min,
              )
            : null;
          const priceCents = cheapestVariant
            ? (cheapestVariant.effectivePriceCents ?? cheapestVariant.priceCents)
            : null;

          return (
            <article
              key={product.id}
              className="liquid-glass flex items-center gap-4 rounded-xl border border-border/80 bg-card/50 p-4"
            >
              {thumbnail ? (
                <Image
                  src={thumbnail.url}
                  alt={product.name}
                  width={80}
                  height={80}
                  className="h-20 w-20 shrink-0 rounded-lg border border-border/50 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-lg border border-border/50 bg-muted text-xs text-muted-foreground">
                  Sin foto
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-xs text-muted-foreground">{product.category.name}</span>
                <h3 className="truncate text-base font-semibold text-foreground">{product.name}</h3>
                <div className="flex items-center justify-between gap-2 pt-1">
                  {priceCents !== null && (
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                      S/ {(priceCents / 100).toFixed(2)}
                    </span>
                  )}
                  <Link
                    href={`/products/${product.id}`}
                    className="rounded-full bg-primary-container px-3 py-1 text-xs font-medium text-on-primary-container hover:opacity-90"
                  >
                    Ver
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
