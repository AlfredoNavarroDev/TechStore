import { describe, expect, it } from "vitest";
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "../order-status";
import type { OrderStatus } from "../api-client";

const ALL_STATUSES: OrderStatus[] = [
  "PENDING_PAYMENT",
  "PAID",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "READY_FOR_PICKUP",
  "PICKED_UP",
  "CANCELLED",
];

describe("ORDER_STATUS_LABEL", () => {
  it("has a Spanish label for all 8 OrderStatus values", () => {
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
    expect(ORDER_STATUS_LABEL.READY_FOR_PICKUP).toBe("Listo para retiro");
    expect(ORDER_STATUS_LABEL.PICKED_UP).toBe("Retirado");
    expect(ORDER_STATUS_LABEL.CANCELLED).toBe("Cancelado");
  });
});

describe("getOrderStatusBadgeProps", () => {
  it("marks PENDING_PAYMENT as warning", () => {
    expect(getOrderStatusBadgeProps("PENDING_PAYMENT")).toEqual({
      variant: "outline",
      className: "text-warning border-warning/30",
    });
  });

  it("marks PAID, DELIVERED, and PICKED_UP as success", () => {
    const expected = { variant: "outline", className: "text-success border-success/30" };
    expect(getOrderStatusBadgeProps("PAID")).toEqual(expected);
    expect(getOrderStatusBadgeProps("DELIVERED")).toEqual(expected);
    expect(getOrderStatusBadgeProps("PICKED_UP")).toEqual(expected);
  });

  it("keeps PREPARING, OUT_FOR_DELIVERY, and READY_FOR_PICKUP neutral", () => {
    const expected = { variant: "secondary" };
    expect(getOrderStatusBadgeProps("PREPARING")).toEqual(expected);
    expect(getOrderStatusBadgeProps("OUT_FOR_DELIVERY")).toEqual(expected);
    expect(getOrderStatusBadgeProps("READY_FOR_PICKUP")).toEqual(expected);
  });

  it("keeps CANCELLED destructive", () => {
    expect(getOrderStatusBadgeProps("CANCELLED")).toEqual({ variant: "destructive" });
  });
});
