import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import OrdersPage from "../page";

// T066 — historial de pedidos propio: estado vacío + listado con expansión
// de detalle inline. Mock del endpoint GET /orders (contract aún en
// desarrollo paralelo en backend, se mockea siguiendo checkout.test.tsx).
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

const { getOrdersMock } = vi.hoisted(() => ({ getOrdersMock: vi.fn() }));
vi.mock("@/lib/api-client", () => ({
  getOrders: getOrdersMock,
}));

describe("OrdersPage", () => {
  it("muestra un estado vacío cuando el usuario no tiene pedidos", async () => {
    getOrdersMock.mockResolvedValue([]);
    render(<OrdersPage />);

    expect(await screen.findByTestId("orders-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("order-row")).not.toBeInTheDocument();
  });

  it("lista los pedidos y expande el detalle al hacer click", async () => {
    getOrdersMock.mockResolvedValue([
      {
        id: "11111111-2222-3333-4444-555555555555",
        status: "PAID",
        fulfillmentType: "DELIVERY",
        deliveryFormattedAddress: "Av. Siempre Viva 123",
        pickupLocationId: null,
        pickupLocationName: null,
        deliveryFeeCents: 500,
        discountCents: 0,
        totalCents: 15000,
        currency: "PEN",
        createdAt: "2026-08-01T00:00:00.000Z",
        items: [
          {
            id: "item-1",
            productVariantId: "pv-1",
            productName: "Mouse inalámbrico",
            quantity: 2,
            unitPriceCents: 7250,
          },
        ],
      },
    ]);
    const user = userEvent.setup();
    render(<OrdersPage />);

    const row = await screen.findByTestId("order-row");
    expect(row).toBeInTheDocument();
    expect(screen.queryByTestId("order-detail")).not.toBeInTheDocument();

    await user.click(row);

    expect(screen.getByTestId("order-detail")).toBeInTheDocument();
    expect(screen.getByText(/Mouse inalámbrico/)).toBeInTheDocument();
    expect(screen.getByText(/Av. Siempre Viva 123/)).toBeInTheDocument();
  });
});
