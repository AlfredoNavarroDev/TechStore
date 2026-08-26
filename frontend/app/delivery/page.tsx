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
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Reparto</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para ver tus pedidos asignados.
        </p>
        <Link
          href="/api/auth/signin"
          className="mt-4 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
        >
          Iniciar sesión
        </Link>
      </div>
    );
  }

  if (!isDelivery) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Reparto</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para repartidores.
        </p>
      </div>
    );
  }

  const list = orders ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
        Pedidos asignados
      </h1>

      {isLoading && (
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando pedidos...</p>
      )}

      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <p
          data-testid="delivery-orders-empty"
          className="mt-10 text-sm text-zinc-500 dark:text-zinc-400"
        >
          No tienes pedidos asignados por el momento.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <ul className="mt-8 divide-y divide-zinc-200 dark:divide-zinc-800">
          {list.map((order) => {
            const canDeliver = order.status === "OUT_FOR_DELIVERY";
            const isUpdating = updatingId === order.id;
            return (
              <li key={order.id} data-testid="delivery-order-row" className="py-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-zinc-50">
                      Pedido #{order.id.slice(0, 8)}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                      {formatDate(order.createdAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {STATUS_LABELS[order.status] ?? order.status}
                  </span>
                </div>

                <div className="mt-3 rounded-md bg-zinc-50 p-4 text-sm dark:bg-zinc-900">
                  {order.deliveryFormattedAddress && (
                    <p className="text-zinc-600 dark:text-zinc-400">
                      Entregar en: {order.deliveryFormattedAddress}
                    </p>
                  )}

                  {order.items?.length > 0 && (
                    <ul className="mt-3 divide-y divide-zinc-200 dark:divide-zinc-800">
                      {order.items.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-4 py-2"
                        >
                          <span className="text-zinc-900 dark:text-zinc-50">
                            {item.productName} × {item.quantity}
                          </span>
                          <span className="text-zinc-600 dark:text-zinc-400">
                            S/ {((item.unitPriceCents * item.quantity) / 100).toFixed(2)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="mt-3 flex justify-between border-t border-zinc-200 pt-2 font-semibold text-zinc-900 dark:border-zinc-800 dark:text-zinc-50">
                    <span>Total</span>
                    <span>S/ {(order.totalCents / 100).toFixed(2)}</span>
                  </div>
                </div>

                {canDeliver && (
                  <button
                    type="button"
                    data-testid="delivery-mark-delivered"
                    onClick={() => handleMarkDelivered(order.id)}
                    disabled={isUpdating}
                    className="mt-4 rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
                  >
                    {isUpdating ? "Actualizando..." : "Marcar como entregado"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
