export const IGV_RATE = 0.18;

export function splitIgv(totalCents: number): {
  baseCents: number;
  igvCents: number;
} {
  const baseCents = Math.round(totalCents / (1 + IGV_RATE));
  return { baseCents, igvCents: totalCents - baseCents };
}
