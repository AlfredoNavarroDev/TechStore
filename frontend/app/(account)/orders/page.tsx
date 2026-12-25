"use client";

import { CajitoFigure } from "@/components/cajito";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  CheckCircle2,
  Circle,
  Phone,
  Truck,
  ClipboardList,
  LogIn,
  UserPlus,
  Lock,
  Radar,
  History,
  FileText,
  Headset,
  ArrowLeft,
  ShieldAlert,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  ShoppingCart,
  Zap,
} from "lucide-react";
import { signIn, useSession } from "next-auth/react";
import { getOrders, type OrderView, type OrderStatus } from "@/lib/api-client";
import { ORDER_STATUS_LABEL, getOrderStatusBadgeProps } from "@/lib/order-status";
import { formatOrderCode } from "@/lib/order-code";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function OrdersSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <Skeleton className="h-7 w-36" />
          <Skeleton className="h-4 w-80" />
        </div>
      </div>

      <div className="liquid-glass mt-8 flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/45 p-6">
        <div className="flex flex-col justify-between gap-2 border-b border-border/60 pb-4 md:flex-row md:items-center">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
          <Skeleton className="h-5 w-24" />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-11 w-full rounded-lg" />
          ))}
        </div>
      </div>

      <div className="mt-8 flex flex-col gap-4">
        <Skeleton className="h-6 w-44" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-36 w-full rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

// T066 — "Mis pedidos" (diseño Stitch mis_pedidos_y_seguimiento_*): pedido(s)
// activo(s) destacados arriba con su progreso real (sin mapa/ETA en vivo —
// no hay tracking GPS del repartidor en el modelo de datos), e historial con
// filtro Todos/Entregados debajo. Cada tarjeta enlaza a /orders/[id].
const TERMINAL_STATUSES: OrderStatus[] = ["DELIVERED", "CANCELLED"];

const DELIVERY_STEPS: { status: OrderStatus; label: string }[] = [
  { status: "PAID", label: "Confirmado" },
  { status: "PREPARING", label: "Preparando" },
  { status: "OUT_FOR_DELIVERY", label: "En camino" },
  { status: "DELIVERED", label: "Entregado" },
];

function getStepIndex(order: OrderView): number {
  return DELIVERY_STEPS.findIndex((step) => step.status === order.status);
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

function money(cents: number): string {
  return `S/ ${(cents / 100).toFixed(2)}`;
}

type HistoryFilter = "all" | "delivered";

export default function OrdersPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [orders, setOrders] = useState<OrderView[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>("all");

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

  const sessionExpired = error === "SESSION_EXPIRED";

  const retryAfterSessionExpired = () => {
    if (sessionStatus !== "authenticated" || isRetrying) return;
    setIsRetrying(true);
    getOrders(session.accessToken)
      .then((data) => {
        setOrders(data);
        setError(null);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar tus pedidos.");
      })
      .finally(() => setIsRetrying(false));
  };

  const list = orders ?? [];
  const activeOrders = useMemo(
    () => list.filter((order) => !TERMINAL_STATUSES.includes(order.status)),
    [list],
  );
  const featuredOrder = activeOrders[0] ?? null;
  const history = useMemo(
    () => list.filter((order) => order.id !== featuredOrder?.id),
    [list, featuredOrder],
  );
  const filteredHistory = useMemo(
    () =>
      historyFilter === "delivered"
        ? history.filter((o) => o.status === "DELIVERED")
        : history,
    [history, historyFilter],
  );

  if (sessionStatus === "loading" || isLoading) {
    return <OrdersSkeleton />;
  }

  if (sessionStatus !== "authenticated") {
    return <OrdersLoggedOut />;
  }

  const isEmpty = list.length === 0;

  return (
    <div className="mx-auto w-full max-w-7xl px-6 py-10">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold text-foreground">Mis pedidos</h1>
          <p className="text-sm text-foreground">
            Sigue tu entrega en tiempo real en Lima Metropolitana y descarga tus comprobantes.
          </p>
        </div>
        {activeOrders.length > 0 && (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-primary-container px-3 py-1.5 text-sm text-on-primary-container">
            <Truck className="h-4 w-4" />
            {activeOrders.length === 1
              ? "1 pedido en camino"
              : `${activeOrders.length} pedidos en camino`}
          </span>
        )}
      </div>

      {sessionExpired && (
        <OrdersSessionExpired onRetry={retryAfterSessionExpired} isRetrying={isRetrying} />
      )}

      {error && !sessionExpired && <p className="mt-4 text-sm text-destructive">{error}</p>}

      {!error && isEmpty && (
        <div data-testid="orders-empty" className="mt-10 text-center">
          <CajitoFigure />
          <p className="text-sm text-muted-foreground">Todavía no tienes pedidos.</p>
          <Button asChild className="liquid-pill mt-4 rounded-full">
            <Link href="/">Ir al catálogo</Link>
          </Button>
        </div>
      )}

      {featuredOrder &&
        (() => {
          const currentStepIdx = getStepIndex(featuredOrder);
          const steps = DELIVERY_STEPS;
          return (
            <section
              aria-label="Seguimiento del pedido activo"
              className="liquid-glass animate-hero mt-8 flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/45 p-6"
            >
              <div className="flex flex-col justify-between gap-2 border-b border-border/60 pb-4 md:flex-row md:items-center">
                <div className="flex flex-col gap-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono text-lg font-semibold tabular-nums text-foreground">
                      Pedido #{formatOrderCode(featuredOrder)}
                    </h2>
                    <Badge
                      {...getOrderStatusBadgeProps(featuredOrder.status)}
                      className={cn("rounded-full", getOrderStatusBadgeProps(featuredOrder.status).className)}
                    >
                      {ORDER_STATUS_LABEL[featuredOrder.status] ?? featuredOrder.status}
                    </Badge>
                  </div>
                  <span className="text-sm text-muted-foreground">
                    Realizado el {formatDate(featuredOrder.createdAt)} · Pagado con Stripe
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-sm text-muted-foreground">Total pagado:</span>
                  <span className="font-mono text-lg font-semibold tabular-nums text-foreground">
                    {money(featuredOrder.totalCents)}
                  </span>
                </div>
              </div>

              <ol aria-label="Progreso del pedido" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {steps.map((step, idx) => {
                  const done = idx <= currentStepIdx;
                  return (
                    <li
                      key={step.status}
                      className={cn(
                        "flex items-center gap-2 rounded-lg p-3",
                        done
                          ? "bg-success-container text-on-success-container"
                          : "bg-muted text-muted-foreground",
                      )}
                    >
                      {done ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <Circle className="h-5 w-5 shrink-0" />}
                      <span className="text-sm font-medium leading-tight">{step.label}</span>
                    </li>
                  );
                })}
              </ol>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="flex flex-col gap-2 lg:col-span-7">
                  <h3 className="text-sm font-semibold text-foreground">Productos del pedido</h3>
                  <ul className="flex flex-col gap-2">
                    {featuredOrder.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/60 p-3 text-sm"
                      >
                        <span className="text-foreground">{item.productName}</span>
                        <span className="font-mono tabular-nums text-muted-foreground">
                          Cant: {item.quantity} · {money(item.unitPriceCents)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col justify-between gap-3 lg:col-span-5">
                  {featuredOrder.assignedDeliveryUserName && (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/60 p-3">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-primary-container text-sm font-medium text-on-primary-container">
                          {featuredOrder.assignedDeliveryUserName
                            .split(" ")
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join("")}
                        </span>
                        <div className="flex flex-col">
                          <span className="text-sm font-medium text-foreground">
                            {featuredOrder.assignedDeliveryUserName}
                          </span>
                          <span className="text-xs text-muted-foreground">Repartidor TechStore</span>
                        </div>
                      </div>
                      {featuredOrder.assignedDeliveryUserPhone && (
                        <Button asChild variant="outline" size="sm" className="rounded-full">
                          <a href={`tel:${featuredOrder.assignedDeliveryUserPhone}`}>
                            <Phone className="h-4 w-4" />
                            Llamar
                          </a>
                        </Button>
                      )}
                    </div>
                  )}
                  <Button asChild variant="outline" className="w-fit self-end rounded-full">
                    <Link href={`/orders/${featuredOrder.id}`}>
                      Ver detalles
                      <ChevronRight className="h-4 w-4" />
                    </Link>
                  </Button>
                </div>
              </div>
            </section>
          );
        })()}

      {!isEmpty && (
        <section aria-label="Historial de pedidos" className="mt-8 flex flex-col gap-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <h2 className="text-lg font-semibold text-foreground">Historial de pedidos</h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHistoryFilter("all")}
                className={cn(
                  "liquid-pill rounded-full px-4 py-1.5 text-sm font-medium",
                  historyFilter === "all"
                    ? "bg-primary text-primary-foreground"
                    : "liquid-glass border border-border/70 bg-card/55 text-foreground",
                )}
              >
                Todos
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter("delivered")}
                className={cn(
                  "liquid-pill rounded-full px-4 py-1.5 text-sm font-medium",
                  historyFilter === "delivered"
                    ? "bg-primary text-primary-foreground"
                    : "liquid-glass border border-border/70 bg-card/55 text-foreground",
                )}
              >
                Entregados
              </button>
            </div>
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredHistory.map((order) => (
              <li key={order.id}>
                <article
                  data-testid="order-row"
                  className="liquid-glass flex flex-col gap-3 rounded-xl border border-border/80 bg-card/45 p-5"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex flex-col">
                      <span className="font-mono text-base font-semibold tabular-nums text-foreground">
                        Pedido #{formatOrderCode(order)}
                      </span>
                      <span className="text-sm text-muted-foreground">
                        {formatDate(order.createdAt)} · Envío a domicilio
                      </span>
                    </div>
                    <Badge
                      {...getOrderStatusBadgeProps(order.status)}
                      className={cn("rounded-full", getOrderStatusBadgeProps(order.status).className)}
                    >
                      {ORDER_STATUS_LABEL[order.status] ?? order.status}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm text-muted-foreground">
                      {order.items[0]?.productName}
                      {order.items.length > 1 ? ` y ${order.items.length - 1} más` : ""}
                    </span>
                    <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                      {money(order.totalCents)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button asChild size="sm" className="liquid-pill rounded-full">
                      <Link href={`/orders/${order.id}`}>Ver detalles</Link>
                    </Button>
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <Link href="/">Volver a comprar</Link>
                    </Button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// Sesión autenticada por NextAuth pero el access token del backend caducó o
// fue revocado (GET /orders responde 401): en vez del "Unauthorized" crudo,
// tarjeta de recuperación (diseño Stitch mis_pedidos_sesi_n_expirada_*) con
// reintento real (vuelve a pedir /orders) y fallback a /login si sigue caído.
function OrdersSessionExpired({
  onRetry,
  isRetrying,
}: {
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const callbackUrl = "/orders";

  return (
    <section
      aria-label="Sesión expirada"
      className="liquid-glass animate-hero mx-auto my-10 flex w-full max-w-2xl flex-col items-center gap-6 rounded-2xl border border-border/80 bg-card/55 p-8 text-center"
    >
      <span className="inline-flex items-center gap-2 rounded-full bg-warning-container px-3.5 py-1.5 text-sm font-medium text-on-warning-container">
        <ShieldAlert className="h-4 w-4" />
        Sesión expirada · Verificación requerida
      </span>

      <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border border-destructive/20 bg-destructive/10 text-destructive">
        <KeyRound className="h-8 w-8" />
      </span>

      <div className="flex max-w-lg flex-col gap-2">
        <h2 className="text-xl font-semibold text-foreground">
          No pudimos validar tu sesión actual
        </h2>
        <p className="text-sm text-muted-foreground">
          Tu token de acceso caducó o fue revocado por seguridad. Vuelve a iniciar sesión para
          cargar tus pedidos, ver el estado de tu envío y descargar tus boletas.
        </p>
      </div>

      <div className="flex w-full max-w-md flex-col gap-3 sm:flex-row">
        <Button asChild className="liquid-pill flex-1 rounded-full">
          <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
            <LogIn className="h-4 w-4" />
            Volver a iniciar sesión
          </Link>
        </Button>
        <Button
          type="button"
          variant="outline"
          className="flex-1 rounded-full"
          onClick={onRetry}
          disabled={isRetrying}
        >
          <RefreshCw className={cn("h-4 w-4", isRetrying && "animate-spin")} />
          {isRetrying ? "Reintentando..." : "Reintentar"}
        </Button>
      </div>

      <p
        role="status"
        className={cn(
          "text-sm text-on-primary-container",
          isRetrying ? "block" : "hidden",
        )}
      >
        Verificando tu sesión...
      </p>

      <div className="grid w-full grid-cols-1 gap-3 border-t border-border/50 pt-4 text-left sm:grid-cols-3">
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-on-primary-container" />
          Tus pedidos están a salvo
        </span>
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <ShoppingCart className="h-4 w-4 text-on-primary-container" />
          Carrito conservado
        </span>
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Zap className="h-4 w-4 text-on-primary-container" />
          Acceso en un clic
        </span>
      </div>

      <Link href="/" className="text-sm font-medium text-on-primary-container hover:underline">
        ← Volver al catálogo
      </Link>
    </section>
  );
}

// Visitante sin sesión (diseño Stitch mis_pedidos_inicia_sesi_n_techstore_*):
// tarjeta de login + panel "qué ganas al entrar". Sin mapa en vivo ni ETA
// (no existen en el modelo) — el bullet de seguimiento describe el progreso
// real por estados que sí mostramos en /orders autenticado.
function OrdersLoggedOut() {
  const callbackUrl = "/orders";

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="liquid-glass flex flex-col gap-5 rounded-2xl border border-border/80 bg-card/45 p-8 lg:col-span-7">
          <span className="inline-flex w-fit items-center gap-2 rounded-full bg-primary-container px-3 py-1 text-sm text-on-primary-container">
            <ClipboardList className="h-4 w-4" />
            Mis pedidos
          </span>
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold text-foreground">
              Inicia sesión para ver tus pedidos.
            </h1>
            <p className="text-sm text-muted-foreground">
              Accede a tu cuenta para consultar el historial de compras, seguir el estado de tus
              envíos y descargar tus comprobantes.
            </p>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild className="liquid-pill flex-1 rounded-full">
              <Link href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}>
                <LogIn className="h-4 w-4" />
                Iniciar sesión
              </Link>
            </Button>
            <Button asChild variant="outline" className="flex-1 rounded-full">
              <Link href="/register">
                <UserPlus className="h-4 w-4" />
                Crear cuenta
              </Link>
            </Button>
          </div>

          <div className="flex items-center gap-3">
            <span className="h-px flex-1 bg-border/60" />
            <span className="text-sm text-muted-foreground">o continúa con</span>
            <span className="h-px flex-1 bg-border/60" />
          </div>

          <button
            type="button"
            onClick={() => signIn("google", { callbackUrl })}
            className="liquid-glass inline-flex w-full items-center justify-center gap-2 rounded-xl border border-border/70 bg-card/75 px-4 py-2.5 text-sm font-medium text-foreground hover:border-primary"
          >
            <span className="text-sm font-semibold text-primary">G</span>
            Continuar con Google
          </button>

          <div className="mt-1 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border/50 pt-4 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4" />
              Seguimiento de pedidos
            </span>
            <span className="inline-flex items-center gap-1.5">
              <FileText className="h-4 w-4" />
              Comprobantes
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Headset className="h-4 w-4" />
              Soporte de entrega
            </span>
          </div>
        </div>

        <div className="liquid-glass flex flex-col gap-4 rounded-2xl border border-border/80 bg-card/60 p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-foreground">Tu panel de seguimiento</h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
              <Lock className="h-3.5 w-3.5" />
              Cuenta requerida
            </span>
          </div>

          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                <Radar className="h-4 w-4" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">Seguimiento de tu pedido</span>
                <span className="text-sm text-muted-foreground">
                  Revisa el estado de cada pedido en tiempo real, paso a paso.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3 border-t border-border/50 pt-4">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                <Phone className="h-4 w-4" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">Contacto con tu repartidor</span>
                <span className="text-sm text-muted-foreground">
                  Llama directo al repartidor asignado mientras tu pedido está en camino.
                </span>
              </div>
            </div>
            <div className="flex items-start gap-3 border-t border-border/50 pt-4">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                <History className="h-4 w-4" />
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-medium text-foreground">Historial completo de compras</span>
                <span className="text-sm text-muted-foreground">
                  Revisa el detalle de cada producto, cupones aplicados y montos en S/.
                </span>
              </div>
            </div>
          </div>

          <Link
            href="/"
            className="mt-1 inline-flex items-center gap-1.5 border-t border-border/50 pt-4 text-sm font-medium text-primary hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a explorar el catálogo
          </Link>
        </div>
      </div>
    </div>
  );
}
