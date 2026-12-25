import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { VariantSelector } from "../variant-selector";
import type { ProductVariant } from "@/lib/api-client";
import { CartCountProvider, useCartCount } from "@/lib/cart-count-context";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
const addCartItemMock = vi.fn().mockResolvedValue({ items: [] });
vi.mock("@/lib/cart-client", () => ({
  addCartItem: (...args: unknown[]) => addCartItemMock(...args),
}));
// El corazón de favoritos no es lo que este archivo prueba — se stubea el
// hook en vez de envolver cada render con WishlistProvider + mock de fetch.
vi.mock("@/lib/wishlist-context", () => ({
  useWishlist: () => ({
    items: [],
    ids: new Set<string>(),
    isLoading: false,
    isInWishlist: () => false,
    toggle: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const baseVariant: ProductVariant = {
  id: "v1",
  attributes: { ram: "16GB" },
  priceCents: 100000,
  stockQuantity: 10,
  effectiveStock: 10,
};

function CartCountReader() {
  const { count } = useCartCount();
  return <span data-testid="shared-count">{count}</span>;
}

describe("VariantSelector stock badge", () => {
  it("shows 'Disponible' when effectiveStock is 5 or more", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(
      <CartCountProvider>
        <VariantSelector variants={[baseVariant]} productName="Test Product" />
      </CartCountProvider>,
    );
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });

  it("shows 'Poco stock' when effectiveStock is below 5", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(
      <CartCountProvider>
        <VariantSelector
          variants={[{ ...baseVariant, effectiveStock: 2 }]}
          productName="Test Product"
        />
      </CartCountProvider>,
    );
    expect(screen.getByText("Poco stock")).toBeInTheDocument();
  });

  it("shows 'Agotado' when effectiveStock is 0", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(
      <CartCountProvider>
        <VariantSelector
          variants={[{ ...baseVariant, effectiveStock: 0 }]}
          productName="Test Product"
        />
      </CartCountProvider>,
    );
    expect(screen.getByText("Agotado")).toBeInTheDocument();
  });

  it("shows 'Agotado' and disables add-to-cart when stockQuantity is nonzero but effectiveStock is 0 (fully held)", () => {
    useSessionMock.mockReturnValue({
      data: { accessToken: "tok" },
      status: "authenticated",
    });
    render(
      <CartCountProvider>
        <VariantSelector
          variants={[{ ...baseVariant, stockQuantity: 10, effectiveStock: 0 }]}
          productName="Test Product"
        />
      </CartCountProvider>,
    );
    expect(screen.getByText("Agotado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /agregar al carrito/i })).toBeDisabled();
  });
});

describe("VariantSelector add-to-cart as guest", () => {
  it("lets an unauthenticated visitor add to cart (guest cart, no login wall)", async () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    addCartItemMock.mockResolvedValueOnce({
      id: "guest-1",
      guest: true,
      items: [{ quantity: 1 }],
    });

    render(
      <CartCountProvider>
        <VariantSelector variants={[baseVariant]} productName="Test Product" />
      </CartCountProvider>,
    );

    const button = screen.getByRole("button", { name: /agregar al carrito/i });
    expect(button).not.toBeDisabled();

    await userEvent.click(button);

    expect(addCartItemMock).toHaveBeenCalledWith({}, baseVariant.id, 1);
    expect(await screen.findByText(/agregado al carrito/i)).toBeInTheDocument();
  });
});

describe("VariantSelector add-to-cart / shared cart count", () => {
  it("publishes the real cart total from the addCartItem response to the shared count", async () => {
    useSessionMock.mockReturnValue({
      data: { accessToken: "tok" },
      status: "authenticated",
    });
    addCartItemMock.mockResolvedValueOnce({
      items: [{ quantity: 2 }, { quantity: 1 }],
    });

    render(
      <CartCountProvider>
        <VariantSelector variants={[baseVariant]} productName="Test Product" />
        <CartCountReader />
      </CartCountProvider>,
    );

    expect(screen.getByTestId("shared-count")).toHaveTextContent("0");

    await userEvent.click(screen.getByRole("button", { name: /agregar al carrito/i }));

    expect(await screen.findByTestId("shared-count")).toHaveTextContent("3");
  });
});
