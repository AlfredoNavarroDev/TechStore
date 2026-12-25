import { actorHeaders, type CartActor } from "./cart-client";
import type { Product } from "./api-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

// Las 3 secciones de lectura nunca deben romper la página que las muestra si
// el backend falla — se degradan a lista vacía en vez de lanzar (fail-open
// también del lado del frontend, espejo del fail-open de RecommendationsService).
// El try/catch cubre tanto un fetch rechazado (conexión rehusada/reiniciada,
// DNS, abort) como un !res.ok o un JSON inválido — mismo criterio que
// recordProductView, que ya tragaba errores de red.
async function safeProductList(fetcher: () => Promise<Response>): Promise<Product[]> {
  try {
    const res = await fetcher();
    if (!res.ok) return [];
    return (await res.json()) as Product[];
  } catch {
    return [];
  }
}

export async function getRelatedProducts(productId: string, limit = 8): Promise<Product[]> {
  return safeProductList(() =>
    fetch(`${API_URL}/recommendations/related/${productId}?limit=${limit}`, {
      cache: "no-store",
    }),
  );
}

export async function getForYouProducts(actor: CartActor, limit = 12): Promise<Product[]> {
  return safeProductList(() =>
    fetch(`${API_URL}/recommendations/for-you?limit=${limit}`, {
      headers: actorHeaders(actor),
      cache: "no-store",
    }),
  );
}

export async function getCartSuggestions(actor: CartActor, limit = 8): Promise<Product[]> {
  return safeProductList(() =>
    fetch(`${API_URL}/cart/suggestions?limit=${limit}`, {
      headers: actorHeaders(actor),
      cache: "no-store",
    }),
  );
}

// Fire-and-forget desde la página de producto — si falla, no debe afectar la
// navegación del usuario (es solo una señal de personalización).
export async function recordProductView(actor: CartActor, productId: string): Promise<void> {
  try {
    await fetch(`${API_URL}/recommendations/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders(actor) },
      body: JSON.stringify({ productId }),
    });
  } catch {
    // intencional — ver comentario arriba
  }
}

// "Historial" de Mi Perfil (mockup historial_techstore_*) — reusa la misma
// señal `recent:<actorKey>` que ya alimenta recordProductView/getForYou, pero
// acá se listan los productos vistos tal cual, no derivados.
export async function getRecentlyViewed(actor: CartActor, limit = 20): Promise<Product[]> {
  return safeProductList(() =>
    fetch(`${API_URL}/recommendations/recent?limit=${limit}`, {
      headers: actorHeaders(actor),
      cache: "no-store",
    }),
  );
}

export async function clearRecentlyViewed(actor: CartActor): Promise<void> {
  const res = await fetch(`${API_URL}/recommendations/recent`, {
    method: "DELETE",
    headers: actorHeaders(actor),
  });
  if (!res.ok) {
    throw new Error(`No se pudo limpiar el historial (${res.status})`);
  }
}
