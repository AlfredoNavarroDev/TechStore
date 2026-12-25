// Perú: precios mostrados ya incluyen IGV (práctica estándar B2C). Esta
// función separa el total cobrado en valor de venta (base imponible) + IGV
// para mostrar el desglose exigido en boleta/factura, sin alterar el monto
// cobrado (totalCents sigue siendo la fuente de verdad para Stripe).
export const IGV_RATE = 0.18;

export function splitIgv(totalCents: number): {
  baseCents: number;
  igvCents: number;
} {
  const baseCents = Math.round(totalCents / (1 + IGV_RATE));
  return { baseCents, igvCents: totalCents - baseCents };
}
