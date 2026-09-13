import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/products",
}));

import AdminLayout from "@/app/admin/layout";

describe("AdminLayout", () => {
  it("renders links to all seven admin sections", () => {
    render(
      <AdminLayout>
        <p>content</p>
      </AdminLayout>,
    );
    for (const label of [
      "Productos",
      "Categorías",
      "Pedidos",
      "Cupones",
      "Promociones",
      "Sucursales",
      "Auditoría",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
  });
});
