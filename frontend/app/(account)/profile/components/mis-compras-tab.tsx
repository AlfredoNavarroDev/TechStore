"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { getOrders, type OrderView } from "@/lib/api-client";
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "@/lib/order-status";
import { formatOrderCode } from "@/lib/order-code";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OrderRowSkeleton } from "@/components/list-skeletons";
import { cn } from "@/lib/utils";

function money(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("es-PE", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

// Pestaña "Mis compras" de Mi Perfil (mockup mis_compras_techstore_*) —
// mismo GET /orders que (account)/orders/page.tsx, listado condensado sin la
// tarjeta de seguimiento del pedido activo (eso sigue viviendo en /orders).
export function MisComprasTab({ accessToken }: { accessToken: string }) {
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getOrders(accessToken)
      .then((data) => {
        if (!cancelled) setOrders(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar tus compras.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [accessToken]);

  if (error) {
    return <p className="text-sm text-destructive">{error}</p>;
  }

  if (orders === null) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-6 w-28" />
          <Skeleton className="h-4 w-16" />
        </div>
        <ul className="flex flex-col gap-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <OrderRowSkeleton key={i} />
          ))}
        </ul>
      </div>
    );
  }

  if (orders.length === 0) {
    return (
      <div className="liquid-glass flex flex-col items-center gap-3 rounded-xl border border-border/80 bg-card/45 p-10 text-center">
        <p className="text-sm text-muted-foreground">Todavía no tienes pedidos.</p>
        <Button asChild className="liquid-pill rounded-full">
          <Link href="/">Ir al catálogo</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-foreground">Mis compras</h2>
        <span className="text-sm text-muted-foreground">
          {orders.length} {orders.length === 1 ? "pedido" : "pedidos"}
        </span>
      </div>
      <ul className="flex flex-col gap-3">
        {orders.map((order) => {
          const badgeProps = getOrderStatusBadgeProps(order.status);
          return (
            <li
              key={order.id}
              className="liquid-glass flex flex-col gap-2 rounded-xl border border-border/80 bg-card/45 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    #{formatOrderCode(order)}
                  </span>
                  <span className="text-xs text-muted-foreground">{formatDate(order.createdAt)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge {...badgeProps} className={cn("rounded-full", badgeProps.className)}>
                    {ORDER_STATUS_LABEL[order.status] ?? order.status}
                  </Badge>
                  <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                    {money(order.totalCents)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-muted-foreground">
                  {order.items[0]?.productName}
                  {order.items.length > 1 ? ` y ${order.items.length - 1} más` : ""}
                </span>
                <Button asChild size="sm" variant="outline" className="rounded-full">
                  <Link href={`/orders/${order.id}`}>
                    Ver detalle
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
