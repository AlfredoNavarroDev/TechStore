// Código legible de pedido (ej. "TS-2026-0791") — derivado determinísticamente
// del id real del pedido, NO un correlativo de facturación SUNAT real (este
// proyecto es solo de portafolio, sin integración fiscal).
export function formatOrderCode(order: { id: string; createdAt: string }): string {
  const year = new Date(order.createdAt).getFullYear();
  const num = parseInt(order.id.replace(/-/g, "").slice(0, 4), 16) % 10000;
  return `TS-${year}-${String(num).padStart(4, "0")}`;
}
