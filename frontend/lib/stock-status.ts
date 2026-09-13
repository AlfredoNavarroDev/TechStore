// Umbral de stock definido en frontend (no existe threshold en backend):
// 0 = sin stock, <5 = poco stock, resto = disponible. Ver
// docs/superpowers/specs/2026-09-13-frontend-redesign-v2-design.md.
export type StockStatus = "available" | "low" | "out";

export function getStockStatus(quantity: number): StockStatus {
  if (quantity <= 0) return "out";
  if (quantity < 5) return "low";
  return "available";
}

export const STOCK_STATUS_LABEL: Record<StockStatus, string> = {
  available: "Disponible",
  low: "Poco stock",
  out: "Agotado",
};

export const STOCK_BADGE_CLASS: Record<StockStatus, string> = {
  available: "text-success border-success/30",
  low: "text-warning border-warning/30",
  out: "",
};
