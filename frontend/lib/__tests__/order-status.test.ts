import { describe, expect, it } from "vitest";
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "../order-status";
import type { OrderStatus } from "../api-client";

const ALL_STATUSES: OrderStatus[] = [
  "PENDING_PAYMENT",
  "PAID",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
];

describe("ORDER_STATUS_LABEL", () => {
  it("has a Spanish label for all 6 OrderStatus values", () => {
    for (const status of ALL_STATUSES) {
      expect(typeof ORDER_STATUS_LABEL[status]).toBe("string");
      expect(ORDER_STATUS_LABEL[status].length).toBeGreaterThan(0);
    }
  });

  it("matches the exact labels used today", () => {
    expect(ORDER_STATUS_LABEL.PENDING_PAYMENT).toBe("Pago pendiente");
    expect(ORDER_STATUS_LABEL.PAID).toBe("Pagado");
    expect(ORDER_STATUS_LABEL.PREPARING).toBe("En preparación");
    expect(ORDER_STATUS_LABEL.OUT_FOR_DELIVERY).toBe("En camino");
    expect(ORDER_STATUS_LABEL.DELIVERED).toBe("Entregado");
    expect(ORDER_STATUS_LABEL.CANCELLED).toBe("Cancelado");
  });
});

describe("getOrderStatusBadgeProps", () => {
  it("marks PENDING_PAYMENT as warning", () => {
    expect(getOrderStatusBadgeProps("PENDING_PAYMENT")).toEqual({
      variant: "outline",
      className: "border-transparent bg-warning-container text-on-warning-container",
    });
  });

  it("marks PAID and DELIVERED as success", () => {
    const expected = {
      variant: "outline",
      className: "border-transparent bg-success-container text-on-success-container",
    };
    expect(getOrderStatusBadgeProps("PAID")).toEqual(expected);
    expect(getOrderStatusBadgeProps("DELIVERED")).toEqual(expected);
  });

  it("marks PREPARING and OUT_FOR_DELIVERY as primary (en curso)", () => {
    const expected = {
      variant: "outline",
      className: "border-transparent bg-primary-container text-on-primary-container",
    };
    expect(getOrderStatusBadgeProps("PREPARING")).toEqual(expected);
    expect(getOrderStatusBadgeProps("OUT_FOR_DELIVERY")).toEqual(expected);
  });

  it("keeps CANCELLED destructive", () => {
    expect(getOrderStatusBadgeProps("CANCELLED")).toEqual({
      variant: "outline",
      className: "border-transparent bg-destructive/10 text-destructive",
    });
  });
});
