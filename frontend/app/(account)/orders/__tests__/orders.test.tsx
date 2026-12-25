import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import OrdersPage from "../page";

// T066 — "Mis pedidos": pedido activo destacado (si hay uno) + historial con
// filtro Todos/Entregados. Cada tarjeta enlaza a /orders/[id].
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

const BASE_ORDER = {
  id: "11111111-2222-3333-4444-555555555555",
  deliveryFormattedAddress: "Av. Siempre Viva 123",
  deliveryFeeCents: 500,
  couponCode: null,
  discountCents: 0,
  totalCents: 15000,
  currency: "PEN",
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
  assignedDeliveryUserId: null,
  assignedDeliveryUserName: null,
  assignedDeliveryUserPhone: null,
  customerName: "Test User",
  customerPhone: null,
  userId: "u1",
  items: [
    {
      id: "item-1",
      productVariantId: "pv-1",
      productName: "Mouse inalámbrico",
      quantity: 2,
      unitPriceCents: 7250,
    },
  ],
};

describe("OrdersPage", () => {
  it("muestra un estado vacío cuando el usuario no tiene pedidos", async () => {
    getOrdersMock.mockResolvedValue([]);
    render(<OrdersPage />);

    expect(await screen.findByTestId("orders-empty")).toBeInTheDocument();
    expect(screen.queryByTestId("order-row")).not.toBeInTheDocument();
  });

  it("destaca un pedido activo con su progreso y lo excluye del historial", async () => {
    getOrdersMock.mockResolvedValue([{ ...BASE_ORDER, status: "OUT_FOR_DELIVERY" }]);
    render(<OrdersPage />);

    expect(await screen.findByText(/1 pedido en camino/)).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Seguimiento del pedido activo" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("order-row")).not.toBeInTheDocument();
  });

  it("lista pedidos terminados en el historial enlazando a su detalle", async () => {
    getOrdersMock.mockResolvedValue([{ ...BASE_ORDER, status: "DELIVERED" }]);
    render(<OrdersPage />);

    const row = await screen.findByTestId("order-row");
    expect(row).toBeInTheDocument();
    expect(screen.getByText(/Mouse inalámbrico/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Ver detalles" }),
    ).toHaveAttribute("href", "/orders/11111111-2222-3333-4444-555555555555");
    expect(screen.queryByText(/pedido en camino/)).not.toBeInTheDocument();
  });
});
