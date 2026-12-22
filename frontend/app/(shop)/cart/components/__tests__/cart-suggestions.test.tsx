import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { CartSuggestions } from "../cart-suggestions";
import type { Product } from "@/lib/api-client";

const getCartSuggestionsMock = vi.fn();
vi.mock("@/lib/recommendations-client", () => ({
  getCartSuggestions: (...args: unknown[]) => getCartSuggestionsMock(...args),
}));

const product: Product = {
  id: "p1",
  name: "Funda protectora",
  description: null,
  brand: null,
  category: { id: "c1", name: "Accesorios", slug: "accesorios" },
  images: [],
  variants: [],
};

describe("CartSuggestions", () => {
  it("pide sugerencias con el actor recibido y las renderiza", async () => {
    getCartSuggestionsMock.mockResolvedValue([product]);
    render(<CartSuggestions actor={{ accessToken: "tok" }} />);
    expect(await screen.findByRole("heading", { name: "Funda protectora" })).toBeInTheDocument();
    expect(getCartSuggestionsMock).toHaveBeenCalledWith({ accessToken: "tok" });
  });

  it("no renderiza nada si no hay sugerencias", async () => {
    getCartSuggestionsMock.mockResolvedValue([]);
    const { container } = render(<CartSuggestions actor={{}} />);
    await waitFor(() => expect(getCartSuggestionsMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
