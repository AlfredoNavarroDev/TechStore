"use client";

import { CajitoFigure } from "@/components/cajito";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  CreditCard,
  MapPin,
  Phone,
  Truck,
  User as UserIcon,
} from "lucide-react";
import { useSession } from "next-auth/react";
import {
  getOrder,
  getOrders,
  type OrderStatus,
  type OrderView,
} from "@/lib/api-client";
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "@/lib/order-status";
import { splitIgv } from "@/lib/igv";
import { formatOrderCode } from "@/lib/order-code";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function OrderDetailSkeleton() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10">
      <Skeleton className="h-4 w-36" />

      <div className="liquid-glass mt-4 flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/45 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-6 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-9 w-32 rounded-full" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
          ))}
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-7">
          <Skeleton className="h-5 w-48" />
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
        <div className="flex flex-col gap-4 lg:col-span-5">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

// Dedicado por pedido (reemplaza el acordeón inline de /orders) para calzar
// con el diseño Stitch (detalle_de_pedido_techstore_desktop/_mobile): header
// con switcher entre pedidos propios, timeline de 4 pasos, columnas
// Productos/Resumen de pago/Datos de entrega. Solo datos reales — sin
// timestamps por paso ni tarjeta de pago inventados (no existen en el modelo).
const DELIVERY_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PAID", label: "Confirmado" },
  { status: "PREPARING", label: "Preparando" },
  { status: "OUT_FOR_DELIVERY", label: "En camino" },
  { status: "DELIVERED", label: "Entregado" },
];

function getStepIndex(order: OrderView): number {
  return DELIVERY_STEPS.findIndex((step) => step.status === order.status);
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es-PE", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

function money(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

export default function OrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { data: session, status: sessionStatus } = useSession();
  const [order, setOrder] = useState<OrderView | null>(null);
  const [siblings, setSiblings] = useState<OrderView[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (sessionStatus !== "authenticated") {
      const timeoutId = setTimeout(() => setIsLoading(false), 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    Promise.all([getOrder(session.accessToken, params.id), getOrders(session.accessToken)])
      .then(([orderData, allOrders]) => {
        if (cancelled) return;
        setOrder(orderData);
        setSiblings(allOrders);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el pedido.");
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionStatus, session, params.id]);

  if (sessionStatus === "loading" || isLoading) {
    return <OrderDetailSkeleton />;
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-foreground">Pedido</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          Inicia sesión para ver el detalle de tu pedido.
        </p>
        <Button asChild className="liquid-pill mt-4 rounded-full">
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-16 text-center">
        <CajitoFigure />
        <h1 className="mt-6 text-2xl font-semibold text-foreground">No encontramos ese pedido</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {error ?? "Puede que no exista o no tengas acceso a él."}
        </p>
        <Button asChild className="liquid-pill mt-4 rounded-full">
          <Link href="/orders">Volver a Mis pedidos</Link>
        </Button>
      </div>
    );
  }

  const itemsTotalCents = order.items.reduce(
    (sum, item) => sum + item.unitPriceCents * item.quantity,
    0,
  );
  const { baseCents, igvCents } = splitIgv(order.totalCents);
  const currentStepIdx = getStepIndex(order);
  const code = formatOrderCode(order);
  const isPaidOrLater = order.status !== "PENDING_PAYMENT" && order.status !== "CANCELLED";

  return (
    <div className="mx-auto w-full max-w-6xl px-6 py-10">
      <Link
        href="/orders"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver a Mis pedidos
      </Link>

      {siblings && siblings.length > 1 && (
        <div
          role="group"
          aria-label="Seleccionar pedido pasado"
          className="mt-4 flex flex-wrap gap-2"
        >
          {siblings.map((sibling) => (
            <Link
              key={sibling.id}
              href={`/orders/${sibling.id}`}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm transition-colors",
                sibling.id === order.id
                  ? "border-primary bg-primary-container text-on-primary-container"
                  : "border-border/60 bg-card/60 text-muted-foreground hover:text-foreground",
              )}
            >
              #{formatOrderCode(sibling)}
            </Link>
          ))}
        </div>
      )}

      <div
        aria-label="Resumen del pedido"
        className="liquid-glass mt-4 flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/45 p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="font-mono text-xl font-semibold tabular-nums text-foreground">
                Pedido #{code}
              </h1>
              <Badge
                {...getOrderStatusBadgeProps(order.status)}
                className={cn("rounded-full", getOrderStatusBadgeProps(order.status).className)}
              >
                {ORDER_STATUS_LABEL[order.status] ?? order.status}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              Realizado el {formatDateTime(order.createdAt)} · Comprobante {code}
            </p>
          </div>
          <Button asChild className="liquid-pill rounded-full">
            <Link href="/">Volver a comprar</Link>
          </Button>
        </div>

        {order.status === "CANCELLED" ? (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            Este pedido fue cancelado.
          </p>
        ) : (
          <ol
            id="order-timeline"
            aria-label="Progreso del pedido"
            className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          >
            {DELIVERY_STEPS.map((step, idx) => {
              const done = idx <= currentStepIdx;
              return (
                <li
                  key={step.status}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-lg p-3 text-center",
                    done
                      ? "bg-success-container text-on-success-container"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? <CheckCircle2 className="h-5 w-5" /> : <Circle className="h-5 w-5" />}
                  <span className="text-xs font-medium leading-tight">{step.label}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-3 lg:col-span-7">
          <h2 className="text-lg font-semibold text-foreground">Productos del pedido</h2>
          <ul className="flex flex-col gap-3">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="liquid-glass flex items-center justify-between gap-4 rounded-xl border border-border/60 bg-card/60 p-4"
              >
                <div className="flex flex-col">
                  <span className="font-medium text-foreground">{item.productName}</span>
                  <span className="text-sm text-muted-foreground">Cantidad: {item.quantity}</span>
                </div>
                <span className="font-mono tabular-nums text-foreground">
                  {money(item.unitPriceCents * item.quantity)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <div className="liquid-glass flex flex-col gap-2 rounded-xl border border-border/60 bg-card/60 p-4 text-sm">
            <h2 className="text-base font-semibold text-foreground">Resumen de pago</h2>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Productos</span>
              <span className="font-mono tabular-nums">{money(itemsTotalCents)}</span>
            </div>
            {order.discountCents > 0 && (
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Descuento{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                <span className="font-mono tabular-nums">- {money(order.discountCents)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-muted-foreground">
              <span>Envío</span>
              <span className="font-mono tabular-nums">
                {order.deliveryFeeCents > 0 ? money(order.deliveryFeeCents) : "Gratis"}
              </span>
            </div>
            <div className="mt-1 flex items-center justify-between border-t border-border/40 pt-1 text-muted-foreground">
              <span>Valor de venta</span>
              <span className="font-mono tabular-nums">{money(baseCents)}</span>
            </div>
            <div className="flex items-center justify-between text-muted-foreground">
              <span>IGV (18%)</span>
              <span className="font-mono tabular-nums">{money(igvCents)}</span>
            </div>
            <div className="flex justify-between border-t border-border/60 pt-2 font-semibold text-foreground">
              <span>Total pagado</span>
              <span className="font-mono tabular-nums">{money(order.totalCents)}</span>
            </div>

            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-border/40 bg-background/40 px-3 py-2">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <CreditCard className="h-4 w-4" />
                Pagado con Stripe
              </span>
              {isPaidOrLater && (
                <Badge variant="outline" className="rounded-full bg-success-container text-on-success-container">
                  Pagado
                </Badge>
              )}
            </div>
          </div>

          <div className="liquid-glass flex flex-col gap-2 rounded-xl border border-border/60 bg-card/60 p-4 text-sm">
            <h2 className="text-base font-semibold text-foreground">Datos de entrega</h2>
            {order.deliveryFormattedAddress && (
              <div className="flex items-start gap-2 text-muted-foreground">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{order.deliveryFormattedAddress}</span>
              </div>
            )}
            {order.customerName && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <UserIcon className="h-4 w-4 shrink-0" />
                <span>{order.customerName}</span>
              </div>
            )}
            {order.customerPhone && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4 shrink-0" />
                <span>{order.customerPhone}</span>
              </div>
            )}
            {order.status === "DELIVERED" && order.assignedDeliveryUserName && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Truck className="h-4 w-4 shrink-0" />
                <span>Entregado por {order.assignedDeliveryUserName}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
