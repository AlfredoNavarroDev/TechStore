const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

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
}

async function parseCartResponse(res: Response): Promise<CartView> {
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.message ?? `No se pudo actualizar el carrito (${res.status})`);
  }
  return res.json() as Promise<CartView>;
}

export async function getCart(accessToken: string): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  return parseCartResponse(res);
}

export async function addCartItem(
  accessToken: string,
  productVariantId: string,
  quantity: number,
): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/items`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ productVariantId, quantity }),
  });
  return parseCartResponse(res);
}

export async function updateCartItem(
  accessToken: string,
  itemId: string,
  quantity: number,
): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/items/${itemId}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ quantity }),
  });
  return parseCartResponse(res);
}

export async function removeCartItem(accessToken: string, itemId: string): Promise<CartView> {
  const res = await fetch(`${API_URL}/cart/items/${itemId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return parseCartResponse(res);
}

// T088 — aplica/quita un cupón sobre el carrito autenticado (previsualización,
// sin reservar uso; el motivo de rechazo llega en `message`, ej. "Este cupón
// ya venció.").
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
