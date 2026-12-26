import Image from "next/image";
import Link from "next/link";
import type { Product } from "@/lib/api-client";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
import { QuickAddButton } from "@/components/quick-add-button";
import { WishlistHeartButton } from "@/components/wishlist-heart-button";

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
  const isOut = stockStatus === "out";

  return (
    <article className="liquid-glass group relative flex h-full flex-col overflow-hidden rounded-xl border border-border/80 bg-card/45 transition-colors duration-150 hover:border-primary">
      <Link href={`/products/${product.id}`} className="relative block aspect-square w-full overflow-hidden bg-muted">
        {thumbnail ? (
          <Image
            src={thumbnail.url}
            alt={product.name}
            fill
            sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
            quality={65}
            className="object-cover transition-transform duration-300 ease-out motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">Sin foto</div>
        )}
        {discountPercent !== null && discountPercent >= 1 && (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center rounded-sm bg-destructive/10 px-2 py-0.5 font-mono text-xs tabular-nums text-destructive">
            -{discountPercent}%
          </span>
        )}
      </Link>

      {cheapestVariant && (
        <WishlistHeartButton
          productVariantId={cheapestVariant.id}
          productName={product.name}
          className="absolute right-2.5 top-2.5"
        />
      )}

      <div className="flex flex-1 flex-col gap-1 p-4">
        <span className="text-xs text-muted-foreground">
          <span>{product.category.name}</span>
          {product.brand && (
            <>
              {" · "}
              <span>{product.brand}</span>
            </>
          )}
        </span>
        <Link href={`/products/${product.id}`} className="block">
          <h2 className="text-base font-semibold text-foreground transition-colors duration-150 group-hover:text-primary">
            {product.name}
          </h2>
        </Link>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <div className="flex flex-col">
            {fromPriceCents !== null && (
              <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                Desde S/ {(fromPriceCents / 100).toFixed(2)}
              </span>
            )}
            {hasDiscount && fromBasePriceCents !== null ? (
              <span className="font-mono text-xs tabular-nums text-muted-foreground line-through">
                S/ {(fromBasePriceCents / 100).toFixed(2)}
              </span>
            ) : (
              <span
                className={
                  stockStatus === "low"
                    ? "inline-flex w-fit items-center rounded-sm bg-warning-container px-1.5 py-0.5 text-xs text-on-warning-container"
                    : isOut
                      ? "inline-flex w-fit items-center rounded-sm bg-destructive/10 px-1.5 py-0.5 text-xs text-destructive"
                      : "inline-flex w-fit items-center rounded-sm bg-success-container px-1.5 py-0.5 text-xs text-on-success-container"
                }
              >
                {STOCK_STATUS_LABEL[stockStatus]}
              </span>
            )}
          </div>

          {cheapestVariant && (
            <QuickAddButton
              productVariantId={cheapestVariant.id}
              productName={product.name}
              disabled={isOut}
            />
          )}
        </div>
      </div>
    </article>
  );
}
