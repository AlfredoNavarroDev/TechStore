import { describe, expect, it } from "vitest";
import { ORDER_STATUS_LABEL, ORDER_STATUS_BADGE_VARIANT } from "../order-status";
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

describe("ORDER_STATUS_BADGE_VARIANT", () => {
  it("matches today's variant mapping exactly (pure extraction, no recolor yet)", () => {
    expect(ORDER_STATUS_BADGE_VARIANT.PENDING_PAYMENT).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.PAID).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.PREPARING).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.OUT_FOR_DELIVERY).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.DELIVERED).toBe("default");
    expect(ORDER_STATUS_BADGE_VARIANT.READY_FOR_PICKUP).toBe("secondary");
    expect(ORDER_STATUS_BADGE_VARIANT.PICKED_UP).toBe("default");
    expect(ORDER_STATUS_BADGE_VARIANT.CANCELLED).toBe("destructive");
  });
});
