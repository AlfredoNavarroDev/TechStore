import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
  signOut: vi.fn(),
}));
const getCartMock = vi.fn().mockResolvedValue({ items: [] });
vi.mock("@/lib/cart-client", () => ({
  getCart: (...args: unknown[]) => getCartMock(...args),
}));

import { SiteHeader } from "@/components/site-header";
import { CartCountProvider, useCartCount } from "@/lib/cart-count-context";

function renderHeader() {
  return render(
    <CartCountProvider>
      <SiteHeader />
    </CartCountProvider>,
  );
}

function CartCountBumper({ to }: { to: number }) {
  const { setCount } = useCartCount();
  return <button onClick={() => setCount(to)}>bump to {to}</button>;
}

describe("SiteHeader", () => {
  it("shows login/register links for a guest", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    renderHeader();
    expect(screen.getByRole("link", { name: /iniciar sesión/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /registrarse/i })).toBeInTheDocument();
  });

  it("shows an Admin link when session.role is ADMIN", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "ADMIN", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    renderHeader();

    const trigger = screen.getByRole("button", { name: /ana/i });
    expect(screen.queryByRole("menuitem", { name: /panel admin/i })).not.toBeInTheDocument();

    await userEvent.click(trigger);

    expect(await screen.findByRole("menuitem", { name: /panel admin/i })).toHaveAttribute(
      "href",
      "/admin/products",
    );
  });

  it("does not show the Admin link when session.role is CUSTOMER", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "CUSTOMER", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    renderHeader();

    expect(screen.getByRole("link", { name: /mis pedidos/i })).toHaveAttribute("href", "/orders");

    await userEvent.click(screen.getByRole("button", { name: /ana/i }));
    expect(screen.queryByRole("menuitem", { name: /panel admin/i })).not.toBeInTheDocument();
  });

  it("shows the delivery dashboard link only for session.role DELIVERY", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "DELIVERY", accessToken: "tok", user: { name: "Beto" } },
      status: "authenticated",
    });
    const { unmount } = renderHeader();

    await userEvent.click(screen.getByRole("button", { name: /beto/i }));
    expect(await screen.findByRole("menuitem", { name: /mis entregas/i })).toHaveAttribute(
      "href",
      "/delivery",
    );
    unmount();

    useSessionMock.mockReturnValue({
      data: { role: "CUSTOMER", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    renderHeader();

    expect(screen.getByRole("link", { name: /mis pedidos/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /ana/i }));
    expect(screen.queryByRole("menuitem", { name: /mis entregas/i })).not.toBeInTheDocument();
  });

  it("never links to /delivery for a guest", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    renderHeader();
    const deliveryLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/delivery");
    expect(deliveryLinks).toHaveLength(0);
  });

  it("fetches and shows the guest cart count for an unauthenticated visitor (guest cart in Redis)", async () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    getCartMock.mockResolvedValueOnce({ items: [{ quantity: 2 }] });

    renderHeader();

    expect(await screen.findByText("2")).toBeInTheDocument();
    expect(getCartMock).toHaveBeenCalledWith({});
  });

  it("updates the cart badge when the shared count changes elsewhere in the tree", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "CUSTOMER", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    render(
      <CartCountProvider>
        <SiteHeader />
        <CartCountBumper to={2} />
      </CartCountProvider>,
    );

    expect(screen.queryByText("2")).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "bump to 2" }));

    expect(await screen.findByText("2")).toBeInTheDocument();
  });
});
