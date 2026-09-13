"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getOrders,
  updateOrderStatus,
  type OrderView,
  type OrderStatus,
} from "@/lib/api-client";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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
const STATUS_LABELS: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "Pago pendiente",
  PAID: "Pagado",
  PREPARING: "En preparación",
  OUT_FOR_DELIVERY: "En camino",
  DELIVERED: "Entregado",
  READY_FOR_PICKUP: "Listo para retiro",
  PICKED_UP: "Retirado",
  CANCELLED: "Cancelado",
};

// Misma convención que (account)/orders/page.tsx: estados terminales
// exitosos -> "default" (sólido); estados en curso -> "secondary" (neutro);
// cancelación -> "destructive". Cubre los ocho valores del enum OrderStatus
// (lib/api-client.ts), no hay más.
const STATUS_BADGE_VARIANT: Record<OrderStatus, "default" | "secondary" | "destructive"> = {
  PENDING_PAYMENT: "secondary",
  PAID: "secondary",
  PREPARING: "secondary",
  OUT_FOR_DELIVERY: "secondary",
  DELIVERED: "default",
  READY_FOR_PICKUP: "secondary",
  PICKED_UP: "default",
  CANCELLED: "destructive",
};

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
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-sm text-muted-foreground">Cargando...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Reparto</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Inicia sesión para ver tus pedidos asignados.
        </p>
        <Button asChild className="mt-4">
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  if (!isDelivery) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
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
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-foreground">
        Pedidos asignados
      </h1>

      {isLoading && (
        <p className="mt-8 text-sm text-muted-foreground">Cargando pedidos...</p>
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
        <div className="mt-8 flex flex-col gap-4">
          {list.map((order) => {
            const canDeliver = order.status === "OUT_FOR_DELIVERY";
            const isUpdating = updatingId === order.id;
            return (
              <Card key={order.id} data-testid="delivery-order-row">
                <CardContent>
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="font-medium text-foreground">
                        Pedido #{order.id.slice(0, 8)}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatDate(order.createdAt)}
                      </p>
                    </div>
                    <Badge variant={STATUS_BADGE_VARIANT[order.status]}>
                      {STATUS_LABELS[order.status] ?? order.status}
                    </Badge>
                  </div>

                  <div className="mt-3 rounded-md bg-muted p-4 text-sm">
                    {order.deliveryFormattedAddress && (
                      <p className="text-muted-foreground">
                        Entregar en: {order.deliveryFormattedAddress}
                      </p>
                    )}

                    {order.items?.length > 0 && (
                      <ul className="mt-3 divide-y divide-border">
                        {order.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-4 py-2"
                          >
                            <span className="text-foreground">
                              {item.productName} × {item.quantity}
                            </span>
                            <span className="font-mono text-muted-foreground">
                              S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="mt-3 flex justify-between border-t border-border pt-2 font-semibold text-foreground">
                      <span>Total</span>
                      <span className="font-mono">S/ {(order.totalCents / 100).toFixed(2)}</span>
                    </div>
                  </div>

                  {canDeliver && (
                    <Button
                      type="button"
                      data-testid="delivery-mark-delivered"
                      onClick={() => handleMarkDelivered(order.id)}
                      disabled={isUpdating}
                      className="mt-4"
                    >
                      {isUpdating ? "Actualizando..." : "Marcar como entregado"}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
