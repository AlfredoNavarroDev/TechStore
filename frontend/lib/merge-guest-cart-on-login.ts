import { getSession } from "next-auth/react";
import { mergeGuestCart } from "@/lib/cart-client";
import { clearGuestCartId, getGuestCartId } from "@/lib/guest-cart";

// FR-007 — llamar justo después de un signIn() exitoso (login y registro),
// antes de redirigir. Si no había carrito de invitado o el merge falla, no
// bloquea el login — el usuario igual entra, solo pierde ese carrito.
export async function mergeGuestCartOnLogin(): Promise<void> {
  const guestCartId = getGuestCartId();
  if (!guestCartId) return;

  try {
    const session = await getSession();
    if (!session?.accessToken) return;
    await mergeGuestCart(session.accessToken, guestCartId);
    clearGuestCartId();
  } catch {
    // best-effort, ver comentario arriba
  }
}
