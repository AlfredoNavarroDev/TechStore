import type { OrderStatus } from "./api-client";

// Extraído de 3 copias byte-idénticas (admin/orders, (account)/orders,
// delivery) — ver docs/superpowers/plans/2026-09-13-admin-badge-homologation.md.
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pago pendiente",
  PAID: "Pagado",
  PREPARING: "En preparación",
  OUT_FOR_DELIVERY: "En camino",
  DELIVERED: "Entregado",
  READY_FOR_PICKUP: "Listo para retiro",
  PICKED_UP: "Retirado",
  CANCELLED: "Cancelado",
};

// Mapeo original (pre-homologación) — Task 2 de este plan lo reemplaza por
// getOrderStatusBadgeProps con colores semánticos reales.
export const ORDER_STATUS_BADGE_VARIANT: Record<
  OrderStatus,
  "default" | "secondary" | "destructive"
> = {
  PENDING_PAYMENT: "secondary",
  PAID: "secondary",
  PREPARING: "secondary",
  OUT_FOR_DELIVERY: "secondary",
  DELIVERED: "default",
  READY_FOR_PICKUP: "secondary",
  PICKED_UP: "default",
  CANCELLED: "destructive",
};
