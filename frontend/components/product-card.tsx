import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";

const STOCK_BADGE_CLASS: Record<ReturnType<typeof getStockStatus>, string> = {
  available: "text-success border-success/30",
  low: "text-warning border-warning/30",
  out: "",
};

export function ProductCard({ product }: { product: Product }) {
  const thumbnail = product.images[0];
  // T099 — "desde" se calcula sobre el precio efectivo (con promoción
  // aplicada si corresponde), no sobre priceCents.
  const cheapestVariant = product.variants.length
    ? product.variants.reduce((min, v) =>
        (v.effectivePriceCents ?? v.priceCents) < (min.effectivePriceCents ?? min.priceCents)
          ? v
          : min,
      )
    : null;
  const fromPriceCents = cheapestVariant
    ? (cheapestVariant.effectivePriceCents ?? cheapestVariant.priceCents)
    : null;
  const fromBasePriceCents = cheapestVariant?.priceCents ?? null;
  const hasDiscount =
    cheapestVariant !== null &&
    fromBasePriceCents !== null &&
    fromPriceCents !== null &&
    fromPriceCents < fromBasePriceCents;
  const discountPercent =
    hasDiscount && fromBasePriceCents !== null && fromPriceCents !== null
      ? Math.round(((fromBasePriceCents - fromPriceCents) / fromBasePriceCents) * 100)
      : null;
  const stockStatus = getStockStatus(cheapestVariant?.effectiveStock ?? 0);

  return (
    <Link href={`/products/${product.id}`} className="block active:scale-[0.98] transition-transform duration-150">
      <Card className="overflow-hidden transition-colors duration-200 hover:border-primary/50">
        <div className="relative aspect-square w-full overflow-hidden bg-muted">
          {thumbnail ? (
            <Image
              src={thumbnail.url}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 33vw, 50vw"
              className="object-cover transition-transform duration-300 ease-out hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Sin foto
            </div>
          )}
          {discountPercent !== null && (
            <Badge variant="destructive" className="absolute right-2 top-2">
              -{discountPercent}%
            </Badge>
          )}
        </div>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground">{product.category.name}</p>
          <h2 className="font-medium text-foreground">{product.name}</h2>
          {product.brand && (
            <p className="text-xs text-muted-foreground">{product.brand}</p>
          )}
          {fromPriceCents !== null && (
            <div className="mt-1 flex items-baseline gap-2">
              {hasDiscount && fromBasePriceCents !== null && (
                <span className="font-mono text-xs text-muted-foreground line-through">
                  S/ {(fromBasePriceCents / 100).toFixed(2)}
                </span>
              )}
              {hasDiscount ? (
                <Badge variant="destructive" className="font-mono">
                  Desde S/ {(fromPriceCents / 100).toFixed(2)}
                </Badge>
              ) : (
                <p className="font-mono text-sm font-semibold text-foreground">
                  Desde S/ {(fromPriceCents / 100).toFixed(2)}
                </p>
              )}
            </div>
          )}
          <Badge
            variant={stockStatus === "out" ? "destructive" : "outline"}
            className={`mt-2 ${STOCK_BADGE_CLASS[stockStatus]}`}
          >
            {STOCK_STATUS_LABEL[stockStatus]}
          </Badge>
        </CardContent>
      </Card>
    </Link>
  );
}
