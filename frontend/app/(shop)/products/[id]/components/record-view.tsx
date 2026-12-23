"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { recordProductView } from "@/lib/recommendations-client";
import type { CartActor } from "@/lib/cart-client";

// Side-effect puro, sin UI: dispara el tracking de "vista de producto" al
// montar. Vive aparte de VariantSelector para no acoplar el tracking a la
// lógica de agregar al carrito.
export function RecordView({ productId }: { productId: string }) {
  const { data: session } = useSession();

  useEffect(() => {
    const actor: CartActor = session ? { accessToken: session.accessToken } : {};
    void recordProductView(actor, productId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, session?.accessToken]);

  return null;
}
