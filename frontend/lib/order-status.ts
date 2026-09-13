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

export interface OrderStatusBadgeProps {
  variant: "outline" | "secondary" | "destructive";
  className?: string;
}

// Homologación de colores (docs/superpowers/plans/2026-09-13-admin-badge-homologation.md):
// PENDING_PAYMENT necesita atención -> warning. PAID/DELIVERED/PICKED_UP son
// estados terminales exitosos -> success (antes usaban "default", el azul
// primario, que no comunica "completado" sino "acción principal"). Los
// estados en curso siguen neutros, CANCELLED sigue destructive.
export function getOrderStatusBadgeProps(status: OrderStatus): OrderStatusBadgeProps {
  switch (status) {
    case "PENDING_PAYMENT":
      return { variant: "outline", className: "text-warning border-warning/30" };
    case "PAID":
    case "DELIVERED":
    case "PICKED_UP":
      return { variant: "outline", className: "text-success border-success/30" };
    case "PREPARING":
    case "OUT_FOR_DELIVERY":
    case "READY_FOR_PICKUP":
      return { variant: "secondary" };
    case "CANCELLED":
      return { variant: "destructive" };
  }
}
