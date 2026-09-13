import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/api-client";
import type { JSX } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function ProductCard({ product }: { product: Product }): JSX.Element {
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

  return (
    <Link href={`/products/${product.id}`}>
      <Card className="overflow-hidden transition-colors hover:border-primary/50">
        <div className="relative aspect-square w-full bg-muted">
          {thumbnail ? (
            <Image
              src={thumbnail.url}
              alt={product.name}
              fill
              sizes="(min-width: 768px) 33vw, 50vw"
              className="object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Sin foto
            </div>
          )}
        </div>
        <CardContent className="p-4">
          <p className="text-xs text-muted-foreground">{product.category.name}</p>
          <h2 className="font-medium text-foreground">{product.name}</h2>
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
        </CardContent>
      </Card>
    </Link>
  );
}
