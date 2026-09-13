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
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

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

// Misma convención que (account)/orders/page.tsx y delivery/page.tsx:
// estados terminales exitosos -> "default" (sólido); estados en curso ->
// "secondary" (neutro); cancelación -> "destructive". Cubre los ocho
// valores del enum OrderStatus (lib/api-client.ts), no hay más.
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
    return <p className="text-sm text-muted-foreground">Cargando...</p>;
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Inicia sesión para administrar pedidos.</p>
        <Button asChild>
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <p className="text-sm text-destructive">
        Acceso denegado: esta vista es solo para administradores.
      </p>
    );
  }

  const list = orders ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;
  const couriers = deliveryUsers ?? [];

  return (
    <div className="space-y-6">
      {isLoading && <p className="text-sm text-muted-foreground">Cargando pedidos...</p>}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="orders-empty"
          className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground"
        >
          No hay pedidos registrados.
        </div>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pedido</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Repartidor</TableHead>
                <TableHead>Creado</TableHead>
                <TableHead>Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((order) => {
                const nextStatuses = getNextStatuses(order.status, order.fulfillmentType);
                const isTerminal = nextStatuses.length === 0;
                const assignedCourier = couriers.find(
                  (u) => u.id === order.assignedDeliveryUserId,
                );

                return (
                  <TableRow key={order.id} data-testid="order-row">
                    <TableCell className="align-top font-mono text-xs text-muted-foreground">
                      {order.id.slice(0, 8)}
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={STATUS_BADGE_VARIANT[order.status]}>
                        {STATUS_LABELS[order.status]}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top text-muted-foreground">
                      {order.fulfillmentType === "DELIVERY" ? "Delivery" : "Retiro en tienda"}
                    </TableCell>
                    <TableCell className="align-top font-mono text-foreground">
                      {formatMoney(order.totalCents, order.currency)}
                    </TableCell>
                    <TableCell className="align-top text-muted-foreground">
                      {order.fulfillmentType === "DELIVERY" ? (
                        assignedCourier ? (
                          courierLabel(assignedCourier)
                        ) : order.assignedDeliveryUserId ? (
                          "Repartidor asignado"
                        ) : (
                          "Sin asignar"
                        )
                      ) : (
                        <span className="text-xs text-muted-foreground/70">—</span>
                      )}
                    </TableCell>
                    <TableCell className="align-top text-muted-foreground">
                      {formatDateTime(order.createdAt)}
                    </TableCell>
                    <TableCell className="align-top">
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
                              className="h-8 rounded-md border border-input bg-transparent px-2 text-xs text-foreground"
                            >
                              <option value="">Seleccionar repartidor...</option>
                              {couriers.map((courier) => (
                                <option key={courier.id} value={courier.id}>
                                  {courierLabel(courier)}
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleAssign(order)}
                              disabled={
                                assigningId === order.id ||
                                !selectedCourier[order.id] ||
                                selectedCourier[order.id] === order.assignedDeliveryUserId
                              }
                            >
                              Asignar
                            </Button>
                          </div>
                        )}
                        {assignErrors[order.id] && (
                          <p className="text-xs text-destructive">{assignErrors[order.id]}</p>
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
                              className="h-8 rounded-md border border-input bg-transparent px-2 text-xs text-foreground"
                            >
                              {nextStatuses.map((status) => (
                                <option key={status} value={status}>
                                  {STATUS_LABELS[status]}
                                </option>
                              ))}
                            </select>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleStatusChange(order)}
                              disabled={updatingStatusId === order.id}
                            >
                              Actualizar estado
                            </Button>
                          </div>
                        )}
                        {statusErrors[order.id] && (
                          <p className="text-xs text-destructive">{statusErrors[order.id]}</p>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
