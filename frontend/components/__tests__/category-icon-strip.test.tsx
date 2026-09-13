import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { CategoryIconStrip } from "../category-icon-strip";
import type { Category } from "@/lib/api-client";

const categories: Category[] = [
  { id: "c1", name: "Laptops", slug: "laptops" },
  { id: "c2", name: "Monitores", slug: "monitores" },
];

describe("CategoryIconStrip", () => {
  it("renders one link per category", () => {
    render(<CategoryIconStrip categories={categories} />);
    expect(screen.getByRole("link", { name: /laptops/i })).toHaveAttribute(
      "href",
      "/?category=laptops",
    );
    expect(screen.getByRole("link", { name: /monitores/i })).toHaveAttribute(
      "href",
      "/?category=monitores",
    );
  });

  it("renders nothing when there are no categories", () => {
    const { container } = render(<CategoryIconStrip categories={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
