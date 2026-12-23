import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RelatedProducts } from "../related-products";
import type { Product } from "@/lib/api-client";

const product: Product = {
  id: "p1",
  name: "Teclado mecánico",
  description: null,
  brand: null,
  category: { id: "c1", name: "Periféricos", slug: "perifericos" },
  images: [],
  variants: [],
};

describe("RelatedProducts", () => {
  it("no renderiza nada si la lista viene vacía", () => {
    const { container } = render(<RelatedProducts products={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renderiza un ProductCard por cada producto relacionado", () => {
    render(<RelatedProducts products={[product]} />);
    expect(screen.getByRole("heading", { name: "Teclado mecánico" })).toBeInTheDocument();
  });

  it("muestra el título de la sección cuando hay productos", () => {
    render(<RelatedProducts products={[product]} />);
    expect(screen.getByRole("heading", { name: "Relacionados", level: 2 })).toBeInTheDocument();
  });
});
