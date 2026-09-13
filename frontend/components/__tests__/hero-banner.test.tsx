import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { HeroBanner } from "../hero-banner";

describe("HeroBanner", () => {
  it("renders the headline and a CTA linking to the catalog anchor", () => {
    render(<HeroBanner />);
    expect(
      screen.getByRole("heading", { name: /todo lo que tu setup necesita/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /ver catálogo/i })).toHaveAttribute(
      "href",
      "#catalogo",
    );
  });
});
