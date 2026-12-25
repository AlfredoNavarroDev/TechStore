import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import OrderDetailPage from "../page";

vi.mock("next/navigation", () => ({
  useParams: () => ({ id: "11111111-2222-3333-4444-555555555555" }),
}));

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

const ORDER = {
  id: "11111111-2222-3333-4444-555555555555",
  status: "PAID" as const,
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
  customerName: "Test User",
  customerPhone: "+51 999 999 999",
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

const { getOrderMock, getOrdersMock } = vi.hoisted(() => ({
  getOrderMock: vi.fn(),
  getOrdersMock: vi.fn(),
}));
vi.mock("@/lib/api-client", () => ({
  getOrder: getOrderMock,
  getOrders: getOrdersMock,
}));

describe("OrderDetailPage", () => {
  it("muestra el detalle del pedido con productos, timeline y pago", async () => {
    getOrderMock.mockResolvedValue(ORDER);
    getOrdersMock.mockResolvedValue([ORDER]);

    render(<OrderDetailPage />);

    expect(await screen.findByText(/Mouse inalámbrico/)).toBeInTheDocument();
    expect(screen.getByText(/Av\. Siempre Viva 123/)).toBeInTheDocument();
    expect(screen.getByText("Total pagado")).toBeInTheDocument();
    expect(screen.getByText(/S\/ 150\.00/)).toBeInTheDocument();
  });
});
