import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ActiveBadge } from "../active-badge";

describe("ActiveBadge", () => {
  it("renders the active label with success styling when active", () => {
    render(<ActiveBadge active activeLabel="Activo" inactiveLabel="Inactivo" />);
    const badge = screen.getByText("Activo");
    expect(badge).toHaveClass("text-success");
  });

  it("renders the inactive label with muted styling when not active", () => {
    render(<ActiveBadge active={false} activeLabel="Activo" inactiveLabel="Inactivo" />);
    const badge = screen.getByText("Inactivo");
    expect(badge).toHaveClass("text-muted-foreground");
  });

  it("supports feminine labels for promotions/pickup-locations", () => {
    render(<ActiveBadge active activeLabel="Activa" inactiveLabel="Inactiva" />);
    expect(screen.getByText("Activa")).toBeInTheDocument();
  });
});
