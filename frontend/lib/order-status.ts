import type { OrderStatus } from "./api-client";

// Extraído de 3 copias byte-idénticas (admin/orders, (account)/orders,
// delivery) — ver docs/superpowers/plans/2026-09-13-admin-badge-homologation.md.
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pago pendiente",
  PAID: "Pagado",
  PREPARING: "En preparación",
  OUT_FOR_DELIVERY: "En camino",
  DELIVERED: "Entregado",
  CANCELLED: "Cancelado",
};

export interface OrderStatusBadgeProps {
  variant: "outline";
  className?: string;
}

// Homologación de colores (docs/superpowers/plans/2026-09-13-admin-badge-homologation.md):
// chips sólidos con los tokens container (calco Stitch) en vez de outline —
// PENDING_PAYMENT necesita atención -> warning. PAID/DELIVERED son estados
// terminales exitosos -> success. En curso -> primary container (stitch
// cat_logo_*/mis_pedidos_*: "En camino" se pinta con primary-container).
// CANCELLED sigue destructive.
export function getOrderStatusBadgeProps(status: OrderStatus): OrderStatusBadgeProps {
  switch (status) {
    case "PENDING_PAYMENT":
      return { variant: "outline", className: "border-transparent bg-warning-container text-on-warning-container" };
    case "PAID":
    case "DELIVERED":
      return { variant: "outline", className: "border-transparent bg-success-container text-on-success-container" };
    case "PREPARING":
    case "OUT_FOR_DELIVERY":
      return { variant: "outline", className: "border-transparent bg-primary-container text-on-primary-container" };
    case "CANCELLED":
      return { variant: "outline", className: "border-transparent bg-destructive/10 text-destructive" };
  }
}
