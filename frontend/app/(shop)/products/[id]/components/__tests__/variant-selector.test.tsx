import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { VariantSelector } from "../variant-selector";
import type { ProductVariant } from "@/lib/api-client";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
vi.mock("@/lib/cart-client", () => ({
  addCartItem: vi.fn(),
}));

const baseVariant: ProductVariant = {
  id: "v1",
  attributes: { ram: "16GB" },
  priceCents: 100000,
  stockQuantity: 10,
  effectiveStock: 10,
};

describe("VariantSelector stock badge", () => {
  it("shows 'Disponible' when effectiveStock is 5 or more", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<VariantSelector variants={[baseVariant]} />);
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });

  it("shows 'Poco stock' when effectiveStock is below 5", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<VariantSelector variants={[{ ...baseVariant, effectiveStock: 2 }]} />);
    expect(screen.getByText("Poco stock")).toBeInTheDocument();
  });

  it("shows 'Agotado' when effectiveStock is 0", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<VariantSelector variants={[{ ...baseVariant, effectiveStock: 0 }]} />);
    expect(screen.getByText("Agotado")).toBeInTheDocument();
  });
});
