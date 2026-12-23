"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { getForYouProducts } from "@/lib/recommendations-client";
import type { Product } from "@/lib/api-client";
import type { CartActor } from "@/lib/cart-client";
import { ProductCard } from "@/components/product-card";

export function ForYouSection() {
  const { data: session, status } = useSession();
  const [products, setProducts] = useState<Product[]>([]);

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

  if (products.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-foreground">Recomendado para ti</h2>
      <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-4">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
