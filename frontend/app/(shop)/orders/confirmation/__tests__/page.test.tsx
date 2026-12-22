import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { accessToken: "tok" }, status: "authenticated" }),
}));
const getForYouProductsMock = vi.fn().mockResolvedValue([]);
vi.mock("@/lib/recommendations-client", () => ({
  getForYouProducts: (...args: unknown[]) => getForYouProductsMock(...args),
}));
import OrderConfirmationPage from "../page";

describe("OrderConfirmationPage", () => {
  it("sigue mostrando el mensaje de confirmación", async () => {
    render(await OrderConfirmationPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/¡Gracias por tu compra!/)).toBeInTheDocument();
  });

  it("monta la sección 'Recomendado para ti' (su propio contenido lo cubre for-you-section.test.tsx)", async () => {
    render(await OrderConfirmationPage({ searchParams: Promise.resolve({}) }));
    expect(getForYouProductsMock).toHaveBeenCalled();
  });
});
