import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import CatalogPage from "../page";

// T028 — estado vacío del catálogo (sin resultados de búsqueda/filtro).
vi.mock("@/lib/api-client", () => ({
  getCategories: vi.fn().mockResolvedValue([]),
  getProducts: vi.fn().mockResolvedValue({
    data: [],
    page: 1,
    pageSize: 20,
    total: 0,
  }),
}));

vi.mock("next-auth/react", () => ({
  useSession: vi.fn(() => ({ data: null, status: "unauthenticated" })),
}));

vi.mock("@/lib/recommendations-client", () => ({
  getForYouProducts: vi.fn().mockResolvedValue([]),
}));

describe("CatalogPage", () => {
  it("muestra un estado vacío cuando no hay productos que coincidan", async () => {
    const ui = await CatalogPage({
      searchParams: Promise.resolve({ q: "producto-que-no-existe-xyz" }),
    });
    render(ui);

    expect(screen.getByTestId("empty-state")).toBeInTheDocument();
    // ForYouSection arranca en su propio estado de carga (skeleton con <li>)
    // mientras resuelve getForYouProducts — hay que esperar a que asiente en
    // "sin recomendaciones" (no renderiza nada) antes de afirmar que el
    // catálogo vacío no tiene ningún listitem.
    await waitFor(() => expect(screen.queryByRole("listitem")).not.toBeInTheDocument());
  });
});
