"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  addToWishlist,
  getWishlist,
  removeFromWishlist,
  type WishlistItemView,
} from "@/lib/api-client";

interface WishlistContextValue {
  items: WishlistItemView[];
  ids: Set<string>;
  isLoading: boolean;
  isInWishlist: (productVariantId: string) => boolean;
  toggle: (productVariantId: string, productName: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

// Estado global de favoritos (mockup favoritos_techstore_*): un solo fetch al
// autenticarse, compartido por las cards del catálogo, el detalle de
// producto y la pestaña Favoritos de Mi Perfil — evita que cada corazón
// dispare su propio GET /wishlist para saber si está marcado.
export function WishlistProvider({ children }: { children: ReactNode }) {
  const { data: session, status } = useSession();
  const [items, setItems] = useState<WishlistItemView[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Reutilizable para el resync manual tras un toggle fallido (llamado desde
  // un event handler, no desde un effect) — separado del useEffect de abajo
  // porque ese no puede disparar setState de forma síncrona en su cuerpo.
  const refresh = useCallback(async () => {
    if (status !== "authenticated") {
      setItems([]);
      return;
    }
    try {
      const data = await getWishlist(session.accessToken);
      setItems(data);
    } catch {
      // Fail-open: favoritos es una comodidad, no debe romper la navegación.
      setItems([]);
    }
  }, [status, session]);

  useEffect(() => {
    if (status !== "authenticated") {
      const timeoutId = setTimeout(() => {
        setItems([]);
        setIsLoading(false);
      }, 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getWishlist(session.accessToken)
      .then((data) => {
        if (!cancelled) setItems(data);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status, session]);

  const ids = useMemo(() => new Set(items.map((item) => item.productVariantId)), [items]);

  const isInWishlist = useCallback(
    (productVariantId: string) => ids.has(productVariantId),
    [ids],
  );

  const toggle = useCallback(
    async (productVariantId: string, productName: string) => {
      if (status !== "authenticated") {
        toast.error("Inicia sesión para guardar favoritos.");
        return;
      }
      const wasSaved = ids.has(productVariantId);
      // Optimista: el corazón cambia al toque, se revierte si el pedido falla.
      setItems((prev) =>
        wasSaved ? prev.filter((item) => item.productVariantId !== productVariantId) : prev,
      );
      try {
        if (wasSaved) {
          await removeFromWishlist(session.accessToken, productVariantId);
          toast.success(`${productName} se quitó de favoritos`);
        } else {
          const created = await addToWishlist(session.accessToken, productVariantId);
          setItems((prev) => [created, ...prev]);
          toast.success(`${productName} se guardó en favoritos`);
        }
      } catch (err) {
        await refresh();
        toast.error(
          err instanceof Error ? err.message : "No se pudo actualizar tus favoritos.",
        );
      }
    },
    [ids, status, session, refresh],
  );

  return (
    <WishlistContext.Provider value={{ items, ids, isLoading, isInWishlist, toggle, refresh }}>
      {children}
    </WishlistContext.Provider>
  );
}

export function useWishlist(): WishlistContextValue {
  const ctx = useContext(WishlistContext);
  if (!ctx) {
    throw new Error("useWishlist must be used within a WishlistProvider");
  }
  return ctx;
}
