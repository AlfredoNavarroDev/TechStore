"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin, Phone, CheckCircle2 } from "lucide-react";
import { useSession } from "next-auth/react";
import {
  getOrders,
  updateOrderStatus,
  type OrderView,
} from "@/lib/api-client";
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "@/lib/order-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function DeliverySkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-1">
        <Skeleton className="h-7 w-56" />
        <Skeleton className="h-4 w-80" />
      </div>
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-56 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

// T081 — panel DELIVERY: lista de pedidos asignados + actualizar estado
// (US5). Mismo patrón de auth client-side que admin/categories/page.tsx
// (useSession + fetch en useEffect + loading/no-auth/access-denied states),
// pero con role check DELIVERY y layout de cards (no tabla) como en
// (account)/orders/page.tsx, porque el repartidor revisa una lista de
// trabajo corta, no administra datos. GET /orders ya viene filtrado por el
// backend a los pedidos con assignedDeliveryUserId === currentUser.id, no
// hace falta ningún query param. La única transición permitida para
// DELIVERY es OUT_FOR_DELIVERY -> DELIVERED (contracts/api.md); cualquier
// otro estado se muestra solo de lectura.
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

export default function DeliveryPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isDelivery = sessionStatus === "authenticated" && session?.role === "DELIVERY";

  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  function loadOrders(accessToken: string) {
    setIsLoading(true);
    setError(null);
    getOrders(accessToken)
      .then((data) => setOrders(data))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar los pedidos asignados.");
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    // Nada que cargar si no hay sesión de repartidor: el render ya corta
    // antes de mostrar isLoading en ese caso (ver checks de sessionStatus /
    // isDelivery más abajo), así que no hace falta tocar el estado aquí.
    if (!isDelivery || !session) return;
    const timeoutId = setTimeout(() => loadOrders(session.accessToken), 0);
    return () => clearTimeout(timeoutId);
  }, [isDelivery, session]);

  async function handleMarkDelivered(orderId: string) {
    if (!isDelivery || !session) return;
    setError(null);
    setUpdatingId(orderId);
    try {
      await updateOrderStatus(session.accessToken, orderId, "DELIVERED");
      loadOrders(session.accessToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el estado del pedido.");
    } finally {
      setUpdatingId(null);
    }
  }

  if (sessionStatus === "loading") {
    return <DeliverySkeleton />;
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-7xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Reparto</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Inicia sesión para ver tus pedidos asignados.
        </p>
        <Button asChild className="liquid-pill mt-4 rounded-full">
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  if (!isDelivery) {
    return (
      <div className="mx-auto w-full max-w-7xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Reparto</h1>
        <p className="mt-4 text-sm text-destructive">
          Acceso denegado: esta vista es solo para repartidores.
        </p>
      </div>
    );
  }

  const list = orders ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold text-foreground">Mis entregas asignadas</h1>
        <p className="text-sm text-muted-foreground">
          Gestiona tus pedidos en ruta y confirma la entrega al cliente.
        </p>
      </div>

      {isLoading && (
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-56 w-full rounded-2xl" />
          ))}
        </div>
      )}

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <p
          data-testid="delivery-orders-empty"
          className="mt-10 text-sm text-muted-foreground"
        >
          No tienes pedidos asignados por el momento.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {list.map((order) => {
            const canDeliver = order.status === "OUT_FOR_DELIVERY";
            const isUpdating = updatingId === order.id;
            return (
              <article
                key={order.id}
                data-testid="delivery-order-row"
                className="liquid-glass flex flex-col justify-between gap-4 rounded-2xl border border-border/80 bg-card/45 p-6"
              >
                <div className="flex flex-col gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base tabular-nums text-foreground">
                          #{order.id.slice(0, 8)}
                        </span>
                        <Badge {...getOrderStatusBadgeProps(order.status)} className={cn("rounded-full", getOrderStatusBadgeProps(order.status).className)}>
                          {ORDER_STATUS_LABEL[order.status] ?? order.status}
                        </Badge>
                      </div>
                      <span className="text-sm text-muted-foreground">{formatDate(order.createdAt)}</span>
                    </div>
                    <span className="font-mono text-base font-semibold tabular-nums text-primary">
                      S/ {(order.totalCents / 100).toFixed(2)}
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 rounded-xl border border-border/60 bg-card/60 p-4">
                    {order.deliveryFormattedAddress && (
                      <div className="flex items-start gap-2">
                        <MapPin className="mt-0.5 h-[18px] w-[18px] shrink-0 text-primary" />
                        <span className="text-sm text-foreground">{order.deliveryFormattedAddress}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-2 border-t border-border/40 pt-2">
                      <Phone className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="text-sm text-foreground">
                        {order.customerName}
                        {order.customerPhone && (
                          <>
                            {" · "}
                            <a href={`tel:${order.customerPhone}`} className="font-mono tabular-nums underline">
                              {order.customerPhone}
                            </a>
                          </>
                        )}
                      </span>
                    </div>
                  </div>

                  {order.items?.length > 0 && (
                    <div className="flex flex-col gap-1.5">
                      <span className="text-sm text-muted-foreground">Ítems del pedido ({order.items.length})</span>
                      <ul className="flex flex-col gap-1 text-sm text-foreground">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex items-center justify-between gap-2">
                            <span>
                              {item.quantity}× {item.productName}
                            </span>
                            <span className="font-mono tabular-nums text-muted-foreground">
                              S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {canDeliver && (
                  <div className="flex justify-end border-t border-border/50 pt-3">
                    <button
                      type="button"
                      data-testid="delivery-mark-delivered"
                      onClick={() => handleMarkDelivered(order.id)}
                      disabled={isUpdating}
                      className="liquid-pill inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-[18px] w-[18px]" />
                      {isUpdating ? "Actualizando..." : "Marcar como entregado"}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
