import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProductCard } from "../product-card";
import type { Product } from "@/lib/api-client";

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
    render(<ProductCard product={baseProduct} />);
    expect(screen.getByRole("heading", { name: "Laptop ASUS TUF Gaming" })).toBeInTheDocument();
    expect(screen.getByText("Desde S/ 5099.00")).toBeInTheDocument();
  });

  it("links to the product detail page", () => {
    render(<ProductCard product={baseProduct} />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/products/p1");
  });

  it("shows the strikethrough price and a discount badge when discounted", () => {
    const discounted: Product = {
      ...baseProduct,
      variants: [{ ...baseProduct.variants[0], effectivePriceCents: 449900 }],
    };
    render(<ProductCard product={discounted} />);
    expect(screen.getByText("S/ 5099.00")).toBeInTheDocument();
    expect(screen.getByText("Desde S/ 4499.00")).toBeInTheDocument();
  });
});
