"use client";

import { useEffect, useState } from "react";
import { getCartSuggestions } from "@/lib/recommendations-client";
import type { CartActor } from "@/lib/cart-client";
import type { Product } from "@/lib/api-client";
import { ProductCard } from "@/components/product-card";

// Separado de CartPage a propósito: recibe el actor ya resuelto por el padre
// (misma fuente de verdad que getCart/addCartItem) en vez de leer la sesión
// de nuevo acá.
export function CartSuggestions({ actor }: { actor: CartActor }) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    getCartSuggestions(actor).then((data) => {
      if (!cancelled) setProducts(data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(actor)]);

  if (products.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-foreground">Te puede interesar</h2>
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
