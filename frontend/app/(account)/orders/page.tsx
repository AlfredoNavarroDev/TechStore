"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { getOrders, type OrderView, type OrderStatus, type FulfillmentType } from "@/lib/api-client";

// T066 — historial de pedidos propio (US3). Mismo patrón de auth que
// cart/page.tsx y checkout/page.tsx: useSession() del lado cliente, prompt
// de login para visitantes sin sesión. El detalle de cada pedido se expande
// inline (no hay ruta /orders/[id] separada en tasks.md).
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

const FULFILLMENT_LABELS: Record<FulfillmentType, string> = {
  DELIVERY: "Envío a domicilio",
  PICKUP: "Retiro en tienda",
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

export default function OrdersPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStatus !== "authenticated") {
      const timeoutId = setTimeout(() => setIsLoading(false), 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getOrders(session.accessToken)
      .then((data) => {
        if (!cancelled) setOrders(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar tus pedidos.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStatus, session]);

  if (sessionStatus === "loading" || isLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando pedidos...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Mis pedidos</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para ver tu historial de pedidos.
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

  const list = orders ?? [];
  const isEmpty = list.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Mis pedidos</h1>

      {error && <p className="mt-4 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {!error && isEmpty && (
        <div data-testid="orders-empty" className="mt-10">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Todavía no tienes pedidos.
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
          >
            Ir al catálogo
          </Link>
        </div>
      )}

      {!isEmpty && (
        <ul className="mt-8 divide-y divide-zinc-200 dark:divide-zinc-800">
          {list.map((order) => {
            const isExpanded = expandedId === order.id;
            return (
              <li key={order.id} className="py-4">
                <button
                  type="button"
                  data-testid="order-row"
                  onClick={() => setExpandedId(isExpanded ? null : order.id)}
                  className="flex w-full items-center justify-between gap-4 text-left"
                  aria-expanded={isExpanded}
                >
                  <div>
                    <p className="font-medium text-zinc-900 dark:text-zinc-50">
                      Pedido #{order.id.slice(0, 8)}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                      {formatDate(order.createdAt)} · {FULFILLMENT_LABELS[order.fulfillmentType] ?? order.fulfillmentType}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-right">
                    <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                      {STATUS_LABELS[order.status] ?? order.status}
                    </span>
                    <p className="w-24 text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      S/ {(order.totalCents / 100).toFixed(2)}
                    </p>
                  </div>
                </button>

                {isExpanded && (
                  <div
                    data-testid="order-detail"
                    className="mt-4 rounded-md bg-zinc-50 p-4 text-sm dark:bg-zinc-900"
                  >
                    {order.fulfillmentType === "DELIVERY" && order.deliveryFormattedAddress && (
                      <p className="text-zinc-600 dark:text-zinc-400">
                        Entrega en: {order.deliveryFormattedAddress}
                      </p>
                    )}
                    {order.fulfillmentType === "PICKUP" && order.pickupLocationName && (
                      <p className="text-zinc-600 dark:text-zinc-400">
                        Retiro en: {order.pickupLocationName}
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
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
