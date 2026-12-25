"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { getForYouProducts } from "@/lib/recommendations-client";
import type { Product } from "@/lib/api-client";
import type { CartActor } from "@/lib/cart-client";
import { ProductCard } from "@/components/product-card";
import { Skeleton } from "@/components/ui/skeleton";

export function ForYouSection() {
  const { data: session, status } = useSession();
  const [products, setProducts] = useState<Product[] | null>(null);

  useEffect(() => {
    if (status === "loading") return;
    const actor: CartActor = session ? { accessToken: session.accessToken } : {};
    let cancelled = false;
    getForYouProducts(actor).then((data) => {
      if (!cancelled) setProducts(data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, session?.accessToken]);

  if (products === null) {
    return (
      <section className="mt-10">
        <div className="flex items-baseline justify-between">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-4 w-28" />
        </div>
        <ul className="mt-6 grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <li key={i} className="h-full">
              <div className="flex h-full flex-col gap-3 rounded-xl border border-border/60 bg-card/60 p-4">
                <Skeleton className="aspect-square w-full rounded-lg" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/3" />
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (products.length === 0) return null;

  return (
    <section className="mt-10">
      <div className="flex items-baseline justify-between">
        <h2 className="text-xl font-semibold text-foreground">Recomendado para ti</h2>
        <span className="text-sm text-muted-foreground">Según tu historial</span>
      </div>
      <ul className="mt-6 grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {products.map((product) => (
          <li key={product.id} className="h-full">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
