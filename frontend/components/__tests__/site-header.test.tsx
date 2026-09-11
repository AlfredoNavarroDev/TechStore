import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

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

  it("shows an Admin link when session.role is ADMIN", () => {
    useSessionMock.mockReturnValue({
      data: { role: "ADMIN", accessToken: "tok", user: { name: "Ana" } },
      status: "authenticated",
    });
    render(<SiteHeader />);
    expect(screen.getByRole("button", { name: /ana/i })).toBeInTheDocument();
  });
});
