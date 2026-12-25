"use client";

import { useState } from "react";
import { ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import { addCartItem, getCart, type CartActor } from "@/lib/cart-client";
import { useCartCount } from "@/lib/cart-count-context";
import { cn } from "@/lib/utils";

// Botón "add_shopping_cart" circular del mockup Stitch (cat_logo_*) — agrega
// 1 unidad de la variante más barata directo desde la card, sin ir al detalle.
export function QuickAddButton({
  productVariantId,
  productName,
  disabled,
  className,
}: {
  productVariantId: string;
  productName: string;
  disabled?: boolean;
  className?: string;
}) {
  const { data: session, status } = useSession();
  const { setCount } = useCartCount();
  const [isAdding, setIsAdding] = useState(false);

  async function handleClick(event: React.MouseEvent) {
    event.preventDefault();
    event.stopPropagation();
    setIsAdding(true);
    try {
      const actor: CartActor =
        status === "authenticated" && session?.accessToken
          ? { accessToken: session.accessToken }
          : {};
      await addCartItem(actor, productVariantId, 1);
      const cart = await getCart(actor);
      setCount(cart.items.reduce((sum, item) => sum + item.quantity, 0));
      toast.success(`${productName} agregado al carrito`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo agregar al carrito.");
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <button
      type="button"
      aria-label={`Agregar ${productName} al carrito`}
      disabled={disabled || isAdding}
      onClick={handleClick}
      className={cn(
        "liquid-pill inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:opacity-60",
        className,
      )}
    >
      <ShoppingCart className="h-[18px] w-[18px]" />
    </button>
  );
}
