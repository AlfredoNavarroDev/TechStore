import { describe, expect, it } from "vitest";
import { Laptop, Gamepad2, Monitor, Mouse, Printer, Cpu, Box } from "lucide-react";
import { getCategoryIcon } from "../category-icon";

describe("getCategoryIcon", () => {
  it("matches laptop/notebook slugs to the Laptop icon", () => {
    expect(getCategoryIcon("laptops")).toBe(Laptop);
    expect(getCategoryIcon("notebooks-14")).toBe(Laptop);
  });

  it("matches gamer/gaming slugs to the Gamepad2 icon", () => {
    expect(getCategoryIcon("gamer")).toBe(Gamepad2);
    expect(getCategoryIcon("laptops-gaming")).toBe(Gamepad2);
  });

  it("matches monitor slugs to the Monitor icon", () => {
    expect(getCategoryIcon("monitores")).toBe(Monitor);
  });

  it("matches peripheral slugs to the Mouse icon", () => {
    expect(getCategoryIcon("perifericos")).toBe(Mouse);
    expect(getCategoryIcon("teclados-y-mouse")).toBe(Mouse);
  });

  it("matches printer slugs to the Printer icon", () => {
    expect(getCategoryIcon("impresoras")).toBe(Printer);
  });

  it("matches desktop/pc slugs to the Cpu icon", () => {
    expect(getCategoryIcon("computadoras-de-escritorio")).toBe(Cpu);
  });

  it("falls back to Box for an unmapped slug", () => {
    expect(getCategoryIcon("cables-y-adaptadores")).toBe(Box);
  });
});
