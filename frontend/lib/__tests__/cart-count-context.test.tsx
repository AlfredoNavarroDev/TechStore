import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CartCountProvider, useCartCount } from "../cart-count-context";

function Consumer() {
  const { count, setCount } = useCartCount();
  return (
    <div>
      <span data-testid="count">{count}</span>
      <button onClick={() => setCount(3)}>set to 3</button>
    </div>
  );
}

describe("CartCountProvider / useCartCount", () => {
  it("starts at 0 and updates when setCount is called", async () => {
    render(
      <CartCountProvider>
        <Consumer />
      </CartCountProvider>,
    );
    expect(screen.getByTestId("count")).toHaveTextContent("0");

    await userEvent.click(screen.getByRole("button", { name: "set to 3" }));

    expect(screen.getByTestId("count")).toHaveTextContent("3");
  });

  it("throws when used outside a CartCountProvider", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<Consumer />)).toThrow(
      "useCartCount must be used within a CartCountProvider",
    );
    consoleError.mockRestore();
  });
});
