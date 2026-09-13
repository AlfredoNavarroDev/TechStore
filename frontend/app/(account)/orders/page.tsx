"use client";

import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { getOrders, type OrderView, type OrderStatus, type FulfillmentType } from "@/lib/api-client";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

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

// Estados terminales exitosos -> "default" (sólido); estados en curso ->
// "secondary" (neutro); cancelación -> "destructive". No hay más valores en
// el enum OrderStatus (lib/api-client.ts) que estos ocho.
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
        <p className="text-sm text-muted-foreground">Cargando pedidos...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Mis pedidos</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Inicia sesión para ver tu historial de pedidos.
        </p>
        <Button asChild className="mt-4">
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  const list = orders ?? [];
  const isEmpty = list.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-foreground">Mis pedidos</h1>

      {error && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {!error && isEmpty && (
        <div data-testid="orders-empty" className="mt-10">
          <p className="text-sm text-muted-foreground">
            Todavía no tienes pedidos.
          </p>
          <Button asChild className="mt-4">
            <Link href="/">Ir al catálogo</Link>
          </Button>
        </div>
      )}

      {!isEmpty && (
        <Table className="mt-8">
          <TableHeader>
            <TableRow>
              <TableHead>Pedido</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((order) => {
              const isExpanded = expandedId === order.id;
              return (
                <Fragment key={order.id}>
                  <TableRow
                    data-testid="order-row"
                    onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setExpandedId(isExpanded ? null : order.id);
                      }
                    }}
                    className="cursor-pointer"
                    aria-expanded={isExpanded}
                    role="button"
                    tabIndex={0}
                  >
                    <TableCell>
                      <p className="font-medium text-foreground">
                        Pedido #{order.id.slice(0, 8)}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatDate(order.createdAt)} · {FULFILLMENT_LABELS[order.fulfillmentType] ?? order.fulfillmentType}
                      </p>
                    </TableCell>
                    <TableCell>
                      <Badge variant={STATUS_BADGE_VARIANT[order.status]}>
                        {STATUS_LABELS[order.status] ?? order.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      S/ {(order.totalCents / 100).toFixed(2)}
                    </TableCell>
                  </TableRow>

                  {isExpanded && (
                    <TableRow>
                      <TableCell colSpan={3} data-testid="order-detail" className="bg-muted text-sm">
                        {order.fulfillmentType === "DELIVERY" && order.deliveryFormattedAddress && (
                          <p className="text-muted-foreground">
                            Entrega en: {order.deliveryFormattedAddress}
                          </p>
                        )}
                        {order.fulfillmentType === "PICKUP" && order.pickupLocationName && (
                          <p className="text-muted-foreground">
                            Retiro en: {order.pickupLocationName}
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
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
