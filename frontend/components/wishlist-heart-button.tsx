"use client";

import { useState } from "react";
import { Heart } from "lucide-react";
import { useWishlist } from "@/lib/wishlist-context";
import { cn } from "@/lib/utils";

// Botón corazón del mockup Stitch v2 (favoritos_techstore_*, cat_logo_*,
// detalle_de_producto_*): circular, relleno rojo cuando está en favoritos.
export function WishlistHeartButton({
  productVariantId,
  productName,
  className,
}: {
  productVariantId: string;
  productName: string;
  className?: string;
}) {
  const { isInWishlist, toggle } = useWishlist();
  const [isPending, setIsPending] = useState(false);
  const saved = isInWishlist(productVariantId);

  async function handleClick(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    setIsPending(true);
    try {
      await toggle(productVariantId, productName);
    } finally {
      setIsPending(false);
    }
  }

  return (
    <button
      type="button"
      aria-label={saved ? `Quitar ${productName} de favoritos` : `Guardar ${productName} en favoritos`}
      aria-pressed={saved}
      disabled={isPending}
      onClick={handleClick}
      className={cn(
        "liquid-glass inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/70 bg-card/80 text-muted-foreground transition-[transform,color] duration-150 hover:text-destructive active:scale-95 disabled:cursor-not-allowed disabled:opacity-60",
        saved && "text-destructive",
        className,
      )}
    >
      <Heart className="h-[18px] w-[18px]" fill={saved ? "currentColor" : "none"} />
    </button>
  );
}
