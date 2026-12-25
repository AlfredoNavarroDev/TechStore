"use client";

import Image from "next/image";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import { useWishlist } from "@/lib/wishlist-context";
import { addCartItem, type CartActor } from "@/lib/cart-client";
import { useCartCount } from "@/lib/cart-count-context";
import { getStockStatus, STOCK_STATUS_LABEL } from "@/lib/stock-status";
import { WishlistHeartButton } from "@/components/wishlist-heart-button";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ProductRowSkeleton } from "@/components/list-skeletons";
import { CajitoFigure } from "@/components/cajito";
import { cn } from "@/lib/utils";

// Pestaña "Favoritos" de Mi Perfil (mockup favoritos_techstore_*).
export function FavoritosTab() {
  const { items, isLoading } = useWishlist();
  const { data: session } = useSession();
  const { setCount } = useCartCount();

  async function handleAddToCart(productVariantId: string, productName: string) {
    try {
      const actor: CartActor = session ? { accessToken: session.accessToken } : {};
      const cart = await addCartItem(actor, productVariantId, 1);
      setCount(cart.items.reduce((sum, item) => sum + item.quantity, 0));
      toast.success(`${productName} agregado al carrito`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo agregar al carrito.");
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-4 w-20" />
        </div>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <ProductRowSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="liquid-glass flex flex-col items-center gap-3 rounded-xl border border-border/80 bg-card/45 p-10 text-center">
        <CajitoFigure />
        <p className="text-sm text-muted-foreground">Aún no guardaste productos.</p>
        <Button asChild className="liquid-pill rounded-full">
          <Link href="/">Ir al catálogo</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">Favoritos</h2>
        <span className="text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? "producto" : "productos"}
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {items.map((item) => {
          const stockStatus = getStockStatus(item.effectiveStock);
          const isOut = stockStatus === "out";
          return (
            <li
              key={item.id}
              className="liquid-glass flex gap-4 rounded-xl border border-border/80 bg-card/45 p-4"
            >
              <Link
                href={`/products/${item.productId}`}
                className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-muted"
              >
                {item.productImageUrl ? (
                  <Image
                    src={item.productImageUrl}
                    alt={item.productName}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                    Sin foto
                  </div>
                )}
              </Link>
              <div className="flex flex-1 flex-col gap-1">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/products/${item.productId}`}
                    className="font-semibold text-foreground hover:text-primary"
                  >
                    {item.productName}
                  </Link>
                  <WishlistHeartButton
                    productVariantId={item.productVariantId}
                    productName={item.productName}
                    className="h-8 w-8 shrink-0"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    S/ {(item.unitPriceCents / 100).toFixed(2)}
                  </span>
                  <span
                    className={cn(
                      "rounded-sm px-1.5 py-0.5 text-xs",
                      isOut
                        ? "bg-destructive/10 text-destructive"
                        : stockStatus === "low"
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-success-container text-on-success-container",
                    )}
                  >
                    {STOCK_STATUS_LABEL[stockStatus]}
                  </span>
                </div>
                <Button
                  size="sm"
                  disabled={isOut}
                  onClick={() => handleAddToCart(item.productVariantId, item.productName)}
                  className="liquid-pill mt-auto w-fit rounded-full"
                >
                  Agregar al carrito
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
