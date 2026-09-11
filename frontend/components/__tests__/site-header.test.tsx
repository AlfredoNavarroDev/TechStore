import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
  signOut: vi.fn(),
}));
vi.mock("@/lib/cart-client", () => ({
  getCart: vi.fn().mockResolvedValue({ items: [] }),
}));

import { SiteHeader } from "@/components/site-header";

describe("SiteHeader", () => {
  it("shows login/register links for a guest", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<SiteHeader />);
    expect(screen.getByRole("link", { name: /iniciar sesión/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /registrarse/i })).toBeInTheDocument();
  });

  it("shows an Admin link when session.role is ADMIN", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "ADMIN", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    render(<SiteHeader />);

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
    render(<SiteHeader />);

    await userEvent.click(screen.getByRole("button", { name: /ana/i }));

    expect(await screen.findByRole("menuitem", { name: /mis pedidos/i })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /panel admin/i })).not.toBeInTheDocument();
  });

  it("shows the delivery dashboard link only for session.role DELIVERY", async () => {
    useSessionMock.mockReturnValue({
      data: { role: "DELIVERY", accessToken: "tok", user: { name: "Beto" } },
      status: "authenticated",
    });
    const { unmount } = render(<SiteHeader />);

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
    render(<SiteHeader />);

    await userEvent.click(screen.getByRole("button", { name: /ana/i }));
    await screen.findByRole("menuitem", { name: /mis pedidos/i });
    expect(screen.queryByRole("menuitem", { name: /mis entregas/i })).not.toBeInTheDocument();
  });

  it("never links to /delivery for a guest", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<SiteHeader />);
    const deliveryLinks = screen
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") === "/delivery");
    expect(deliveryLinks).toHaveLength(0);
  });
});
