import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ForYouSection } from "../for-you-section";
import type { Product } from "@/lib/api-client";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
const getForYouProductsMock = vi.fn();
vi.mock("@/lib/recommendations-client", () => ({
  getForYouProducts: (...args: unknown[]) => getForYouProductsMock(...args),
}));

const product: Product = {
  id: "p1",
  name: "Audífonos inalámbricos",
  description: null,
  brand: null,
  category: { id: "c1", name: "Audio", slug: "audio" },
  images: [],
  variants: [],
};

describe("ForYouSection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });
  it("muestra un skeleton mientras carga y no renderiza nada si la lista viene vacía", async () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    getForYouProductsMock.mockResolvedValue([]);
    const { container } = render(<ForYouSection />);
    expect(container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    await waitFor(() => expect(getForYouProductsMock).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it("renderiza los productos recomendados una vez cargan", async () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    getForYouProductsMock.mockResolvedValue([product]);
    render(<ForYouSection />);
    expect(await screen.findByRole("heading", { name: "Audífonos inalámbricos" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recomendado para ti", level: 2 })).toBeInTheDocument();
  });

  it("espera a que la sesión resuelva antes de pedir recomendaciones (evita doble fetch)", () => {
    useSessionMock.mockReturnValue({ data: null, status: "loading" });
    render(<ForYouSection />);
    expect(getForYouProductsMock).not.toHaveBeenCalled();
  });
});
