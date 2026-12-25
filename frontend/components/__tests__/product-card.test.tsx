import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductCard } from "../product-card";
import type { Product } from "@/lib/api-client";
import { CartCountProvider } from "@/lib/cart-count-context";

vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: null, status: "unauthenticated" }),
}));
// El corazón de favoritos no es lo que este archivo prueba.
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

function renderCard(product: Product) {
  return render(
    <CartCountProvider>
      <ProductCard product={product} />
    </CartCountProvider>,
  );
}

const baseProduct: Product = {
  id: "p1",
  name: "Laptop ASUS TUF Gaming",
  description: null,
  brand: "ASUS",
  category: { id: "c1", name: "Laptops", slug: "laptops" },
  images: [],
  variants: [
    {
      id: "v1",
      attributes: { ram: "16GB" },
      priceCents: 509900,
      stockQuantity: 10,
      effectiveStock: 10,
      effectivePriceCents: 509900,
    },
  ],
};

describe("ProductCard", () => {
  it("renders the product name and price", () => {
    renderCard(baseProduct);
    expect(screen.getByRole("heading", { name: "Laptop ASUS TUF Gaming" })).toBeInTheDocument();
    expect(screen.getByText("Desde S/ 5099.00")).toBeInTheDocument();
  });

  it("links to the product detail page", () => {
    renderCard(baseProduct);
    const links = screen.getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      expect(link).toHaveAttribute("href", "/products/p1");
    }
  });

  it("shows the strikethrough price and a discount badge when discounted", () => {
    const discounted: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectivePriceCents: 449900 }],
    };
    renderCard(discounted);
    expect(screen.getByText("S/ 5099.00")).toBeInTheDocument();
    expect(screen.getByText("Desde S/ 4499.00")).toBeInTheDocument();
  });

  it("shows the brand when present", () => {
    renderCard(baseProduct);
    expect(screen.getByText("ASUS")).toBeInTheDocument();
  });

  it("does not render a brand line when brand is null", () => {
    renderCard({ ...baseProduct, brand: null });
    expect(screen.queryByText("ASUS")).not.toBeInTheDocument();
  });

  it("shows an 'Agotado' stock badge when effectiveStock is 0", () => {
    const outOfStock: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectiveStock: 0 }],
    };
    renderCard(outOfStock);
    expect(screen.getByText("Agotado")).toBeInTheDocument();
  });

  it("shows a 'Poco stock' badge when effectiveStock is below 5", () => {
    const lowStock: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectiveStock: 3 }],
    };
    renderCard(lowStock);
    expect(screen.getByText("Poco stock")).toBeInTheDocument();
  });

  it("shows a 'Disponible' badge when effectiveStock is 5 or more", () => {
    renderCard(baseProduct);
    expect(screen.getByText("Disponible")).toBeInTheDocument();
  });

  it("shows a discount percentage badge when discounted", () => {
    const discounted: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectivePriceCents: 254950 }],
    };
    renderCard(discounted);
    expect(screen.getByText("-50%")).toBeInTheDocument();
  });
});
