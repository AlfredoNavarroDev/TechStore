import { describe, expect, it } from "vitest";
import { getStockStatus, STOCK_STATUS_LABEL } from "../stock-status";

describe("getStockStatus", () => {
  it("returns 'out' when quantity is 0", () => {
    expect(getStockStatus(0)).toBe("out");
  });

  it("returns 'low' when quantity is below 5", () => {
    expect(getStockStatus(1)).toBe("low");
    expect(getStockStatus(4)).toBe("low");
  });

  it("returns 'available' when quantity is 5 or more", () => {
    expect(getStockStatus(5)).toBe("available");
    expect(getStockStatus(100)).toBe("available");
  });
});

describe("STOCK_STATUS_LABEL", () => {
  it("has a Spanish label for every status", () => {
    expect(STOCK_STATUS_LABEL.available).toBe("Disponible");
    expect(STOCK_STATUS_LABEL.low).toBe("Poco stock");
    expect(STOCK_STATUS_LABEL.out).toBe("Agotado");
  });
});
