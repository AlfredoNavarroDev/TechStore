"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getOrders,
  getUsers,
  assignOrderDelivery,
  updateOrderStatus,
  type OrderView,
  type OrderStatus,
  type FulfillmentType,
  type PublicUser,
} from "@/lib/api-client";

// T080 — panel admin: asignación de repartidor + avance de estado de
// pedidos (US5, FR-022/FR-023). Mismo patrón de auth client-side que
// admin/categories/page.tsx + admin/audit-log/page.tsx (useSession + fetch
// en useEffect + loading/error/empty states); no existe admin/layout.tsx
// que centralice el check de rol ADMIN, así que se repite aquí. GET /orders
// ya devuelve todos los pedidos para ADMIN (contracts/api.md §Pedidos).
// Transiciones de estado espejadas del backend (orders.service.ts) solo
// para UX — el servidor es la autoridad y las vuelve a validar.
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

const STATUS_BADGE_CLASSES: Record<OrderStatus, string> = {
  PENDING_PAYMENT: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  PAID: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
  PREPARING: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400",
  OUT_FOR_DELIVERY: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400",
  DELIVERED: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  READY_FOR_PICKUP: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400",
  PICKED_UP: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
  CANCELLED: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
};

function getNextStatuses(
  status: OrderStatus,
  fulfillmentType: FulfillmentType,
): OrderStatus[] {
  switch (status) {
    case "PENDING_PAYMENT":
      return ["PAID", "CANCELLED"];
    case "PAID":
      return ["PREPARING"];
    case "PREPARING":
      return fulfillmentType === "DELIVERY" ? ["OUT_FOR_DELIVERY"] : ["READY_FOR_PICKUP"];
    case "OUT_FOR_DELIVERY":
      return ["DELIVERED"];
    case "READY_FOR_PICKUP":
      return ["PICKED_UP"];
    default:
      return [];
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-PE", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function formatMoney(cents: number, currency: string): string {
  try {
    return new Intl.NumberFormat("es-PE", { style: "currency", currency }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`;
  }
}

function courierLabel(user: PublicUser): string {
  return `${user.name} (${user.email})`;
}

export default function AdminOrdersPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = sessionStatus === "authenticated" && session?.role === "ADMIN";

  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [deliveryUsers, setDeliveryUsers] = useState<PublicUser[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCourier, setSelectedCourier] = useState<Record<string, string>>({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignErrors, setAssignErrors] = useState<Record<string, string>>({});

  const [selectedNextStatus, setSelectedNextStatus] = useState<Record<string, OrderStatus>>({});
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);
  const [statusErrors, setStatusErrors] = useState<Record<string, string>>({});

  function loadData(accessToken: string) {
    setIsLoading(true);
    setError(null);
    Promise.all([getOrders(accessToken), getUsers(accessToken, "DELIVERY")])
      .then(([ordersData, usersData]) => {
        setOrders(ordersData);
        setDeliveryUsers(usersData);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar los pedidos.");
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (!isAdmin || sessionStatus !== "authenticated") {
      setIsLoading(false);
      return;
    }
    loadData(session.accessToken);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, sessionStatus]);

  async function handleAssign(order: OrderView) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    const courierId = selectedCourier[order.id];
    if (!courierId) return;
    setAssignErrors((prev) => ({ ...prev, [order.id]: "" }));
    setAssigningId(order.id);
    try {
      await assignOrderDelivery(session.accessToken, order.id, courierId);
      loadData(session.accessToken);
    } catch (err) {
      setAssignErrors((prev) => ({
        ...prev,
        [order.id]: err instanceof Error ? err.message : "No se pudo asignar el repartidor.",
      }));
    } finally {
      setAssigningId(null);
    }
  }

  async function handleStatusChange(order: OrderView) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    const nextStatus = selectedNextStatus[order.id];
    if (!nextStatus) return;
    setStatusErrors((prev) => ({ ...prev, [order.id]: "" }));
    setUpdatingStatusId(order.id);
    try {
      await updateOrderStatus(session.accessToken, order.id, nextStatus);
      loadData(session.accessToken);
    } catch (err) {
      setStatusErrors((prev) => ({
        ...prev,
        [order.id]: err instanceof Error ? err.message : "No se pudo actualizar el estado.",
      }));
    } finally {
      setUpdatingStatusId(null);
    }
  }

  if (sessionStatus === "loading") {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Pedidos</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para administrar pedidos.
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

  if (!isAdmin) {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Pedidos</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para administradores.
        </p>
      </div>
    );
  }

  const list = orders ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;
  const couriers = deliveryUsers ?? [];

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Pedidos</h1>

      {isLoading && (
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando pedidos...</p>
      )}

      {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <p data-testid="orders-empty" className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
          No hay pedidos registrados.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2 pr-4">Pedido</th>
                <th className="py-2 pr-4">Estado</th>
                <th className="py-2 pr-4">Tipo</th>
                <th className="py-2 pr-4">Total</th>
                <th className="py-2 pr-4">Repartidor</th>
                <th className="py-2 pr-4">Creado</th>
                <th className="py-2 pr-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((order) => {
                const nextStatuses = getNextStatuses(order.status, order.fulfillmentType);
                const isTerminal = nextStatuses.length === 0;
                const assignedCourier = couriers.find(
                  (u) => u.id === order.assignedDeliveryUserId,
                );

                return (
                  <tr key={order.id} data-testid="order-row">
                    <td className="py-3 pr-4 align-top font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {order.id.slice(0, 8)}
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_BADGE_CLASSES[order.status]}`}
                      >
                        {STATUS_LABELS[order.status]}
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                      {order.fulfillmentType === "DELIVERY" ? "Delivery" : "Retiro en tienda"}
                    </td>
                    <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                      {formatMoney(order.totalCents, order.currency)}
                    </td>
                    <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                      {order.fulfillmentType === "DELIVERY" ? (
                        assignedCourier ? (
                          courierLabel(assignedCourier)
                        ) : order.assignedDeliveryUserId ? (
                          "Repartidor asignado"
                        ) : (
                          "Sin asignar"
                        )
                      ) : (
                        <span className="text-xs text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(order.createdAt)}
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <div className="flex flex-col gap-3">
                        {order.fulfillmentType === "DELIVERY" && (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={selectedCourier[order.id] ?? order.assignedDeliveryUserId ?? ""}
                              onChange={(e) =>
                                setSelectedCourier((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value,
                                }))
                              }
                              className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                            >
                              <option value="">Seleccionar repartidor...</option>
                              {couriers.map((courier) => (
                                <option key={courier.id} value={courier.id}>
                                  {courierLabel(courier)}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleAssign(order)}
                              disabled={
                                assigningId === order.id ||
                                !selectedCourier[order.id] ||
                                selectedCourier[order.id] === order.assignedDeliveryUserId
                              }
                              className="rounded-md bg-zinc-900 px-3 py-1 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
                            >
                              Asignar
                            </button>
                          </div>
                        )}
                        {assignErrors[order.id] && (
                          <p className="text-xs text-red-600 dark:text-red-500">
                            {assignErrors[order.id]}
                          </p>
                        )}

                        {!isTerminal && (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={selectedNextStatus[order.id] ?? nextStatuses[0]}
                              onChange={(e) =>
                                setSelectedNextStatus((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value as OrderStatus,
                                }))
                              }
                              className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
                            >
                              {nextStatuses.map((status) => (
                                <option key={status} value={status}>
                                  {STATUS_LABELS[status]}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleStatusChange(order)}
                              disabled={updatingStatusId === order.id}
                              className="rounded-md border border-zinc-300 px-3 py-1 text-xs font-medium text-zinc-700 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300"
                            >
                              Actualizar estado
                            </button>
                          </div>
                        )}
                        {statusErrors[order.id] && (
                          <p className="text-xs text-red-600 dark:text-red-500">
                            {statusErrors[order.id]}
                          </p>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
