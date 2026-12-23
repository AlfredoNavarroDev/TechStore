const STORAGE_KEY = "techstore_guest_cart_id";

// El id de carrito de invitado lo genera el backend (crypto.randomUUID() en
// CartService) y viaja de vuelta en CartView.id — acá solo lo persistimos
// entre requests del mismo visitante hasta que inicia sesión (merge, FR-007).
export function getGuestCartId(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
}

export function setGuestCartId(id: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, id);
}

export function clearGuestCartId(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}
