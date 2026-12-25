import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import CheckoutPage from "../page";

// T042 — el formulario de checkout se bloquea con carrito vacío: sin resumen,
// sin mapa y sin botón de pago habilitado/renderizado.
vi.mock("next-auth/react", () => ({
  useSession: () => ({
    data: {
      accessToken: "test-token",
      role: "USER",
      user: { id: "u1", name: "Test User", email: "test@example.com" },
      expires: "2099-01-01T00:00:00.000Z",
    },
    status: "authenticated",
  }),
}));

vi.mock("@/lib/cart-client", () => ({
  getCart: vi.fn().mockResolvedValue({
    id: "c1",
    guest: false,
    items: [],
    subtotalCents: 0,
    couponCode: null,
    discountCents: 0,
    baseCents: 0,
    igvCents: 0,
  }),
}));

describe("CheckoutPage", () => {
  it("bloquea el checkout cuando el carrito está vacío", async () => {
    render(<CheckoutPage />);

    expect(await screen.findByTestId("checkout-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("checkout-submit")).not.toBeInTheDocument();
  });
});
