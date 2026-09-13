import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
vi.mock("@/lib/api-client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api-client")>("@/lib/api-client");
  return {
    ...actual,
    getCategories: vi.fn().mockResolvedValue([]),
    getProducts: vi.fn().mockResolvedValue({ data: [], page: 1, pageSize: 20, total: 0 }),
  };
});

import ProductsPage from "../page";

describe("admin products variant stock display", () => {
  it("renders a page without crashing so the variant-row markup can be reached by future tests", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "ADMIN", accessToken: "tok" },
      status: "authenticated",
    });
    render(<ProductsPage />);
    expect(await screen.findByRole("button", { name: /nuevo producto/i })).toBeInTheDocument();
  });
});
