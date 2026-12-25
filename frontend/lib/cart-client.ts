import { getGuestCartId, setGuestCartId } from "@/lib/guest-cart";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";
const GUEST_CART_HEADER = "x-guest-cart-id";

export interface CartItemView {
  id: string;
  productVariantId: string;
  quantity: number;
  unitPriceCents: number;
  productName: string;
  effectiveStock: number;
}

export interface CartView {
  id: string;
  guest: boolean;
  items: CartItemView[];
  subtotalCents: number;
  couponCode: string | null;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  baseCents: number;
  igvCents: number;
}

// Autenticado (Bearer) o invitado (header X-Guest-Cart-Id, carrito en Redis —
// backend/src/cart/cart.controller.ts). Sin guestCartId todavía, el backend
// genera uno nuevo en la respuesta; cartFetch lo persiste para las próximas
// llamadas (lib/guest-cart.ts).
export type CartActor = { accessToken: string } | { guestCartId?: string };

function isAuthenticated(actor: CartActor): actor is { accessToken: string } {
  return "accessToken" in actor;
}

export function actorHeaders(actor: CartActor): Record<string, string> {
  if (isAuthenticated(actor)) {
    return { Authorization: `Bearer ${actor.accessToken}` };
  }
  const guestCartId = actor.guestCartId ?? getGuestCartId();
  return guestCartId ? { [GUEST_CART_HEADER]: guestCartId } : {};
}

async function parseCartResponse(res: Response): Promise<CartView> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo actualizar el carrito (${res.status})`);
  }
  const cart = (await res.json()) as CartView;
  if (cart.guest) setGuestCartId(cart.id);
  return cart;
}

export async function getCart(actor: CartActor): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart`, {
    headers: actorHeaders(actor),
    cache: "no-store",
  });
  return parseCartResponse(res);
}

export async function addCartItem(
  actor: CartActor,
  productVariantId: string,
  quantity: number,
): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/items`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...actorHeaders(actor) },
    body: JSON.stringify({ productVariantId, quantity }),
  });
  return parseCartResponse(res);
}

export async function updateCartItem(
  actor: CartActor,
  itemId: string,
  quantity: number,
): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/items/${itemId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...actorHeaders(actor) },
    body: JSON.stringify({ quantity }),
  });
  return parseCartResponse(res);
}

export async function removeCartItem(actor: CartActor, itemId: string): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/items/${itemId}`, {
    method: "DELETE",
    headers: actorHeaders(actor),
  });
  return parseCartResponse(res);
}

// T088 — aplica/quita un cupón sobre el carrito autenticado (previsualización,
// sin reservar uso; el motivo de rechazo llega en `message`, ej. "Este cupón
// ya venció."). Cupones no aplican a carrito de invitado (checkout exige login).
export async function applyCoupon(accessToken: string, code: string): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/coupon`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ code }),
  });
  return parseCartResponse(res);
}

export async function removeCoupon(accessToken: string): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/coupon`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseCartResponse(res);
}

// FR-007 — fusiona el carrito de invitado al carrito autenticado justo
// después del login (signIn() exitoso, antes de redirigir). No falla el login
// si no hay guestCartId guardado o si el merge da error (carrito vacío igual
// sirve); mergeCartOnLogin.ts hace el try/catch, acá solo el fetch.
export async function mergeGuestCart(
  accessToken: string,
  guestCartId: string,
): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/merge`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ guestCartId }),
  });
  return parseCartResponse(res);
}
