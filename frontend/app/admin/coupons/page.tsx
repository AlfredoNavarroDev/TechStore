"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Plus } from "lucide-react";
import {
  getCoupons,
  createCoupon,
  updateCoupon,
  type Coupon,
  type CouponDiscountType,
  type CreateCouponInput,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// T092 — panel admin: gestión de cupones (US6). Mismo patrón de auth
// client-side y de CRUD que admin/categories/page.tsx (Task 16, referencia
// principal para los patrones de Sheet/AlertDialog con foco controlado por
// estado). Shape { id, code, discountType, discountValue,
// minOrderAmountCents, maxTotalUses, maxUsesPerUser, usedCount, validFrom,
// validUntil, active } confirmado contra frontend/lib/api-client.ts (T089).
// No hay DELETE — desactivar/reactivar es PATCH { active } (data-model.md:
// "ADMIN puede desactivar sin borrar"). Por eso solo "Desactivar" (acción
// destructiva-ish, reversible pero con efecto real: deja de poder usarse)
// pasa por AlertDialog de confirmación; "Activar" es una acción neutra/
// positiva y se dispara directo, sin diálogo, igual que antes del restyle.
//
// Clases compartidas para el <select> nativo de tipo de descuento, que no
// tiene primitiva shadcn instalada: mismos tokens que <Input> (ver
// admin/products/page.tsx NATIVE_CONTROL_CLASS).
const NATIVE_CONTROL_CLASS =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function formatMoneyCents(cents: number): string {
  try {
    return new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN" }).format(
      cents / 100,
    );
  } catch {
    return `S/ ${(cents / 100).toFixed(2)}`;
  }
}

function formatDiscount(coupon: Coupon): string {
  if (coupon.discountType === "PERCENTAGE") {
    return `${coupon.discountValue}%`;
  }
  return formatMoneyCents(coupon.discountValue);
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

// Convierte un ISO string (UTC) al formato que espera un <input
// type="datetime-local"> ("YYYY-MM-DDTHH:mm"), usando componentes de hora
// LOCAL del navegador (no UTC) para que lo mostrado coincida con lo que el
// usuario espera ver/editar.
function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

// Convierte el valor de un <input type="datetime-local"> (interpretado por
// el navegador como hora local, sin timezone) a un ISO string en UTC para
// enviar al backend.
function fromDatetimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}

export default function AdminCouponsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = sessionStatus === "authenticated" && session?.role === "ADMIN";

  const [coupons, setCoupons] = useState<Coupon[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<CouponDiscountType>("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState("");
  const [minOrderAmountCents, setMinOrderAmountCents] = useState("");
  const [maxTotalUses, setMaxTotalUses] = useState("");
  const [maxUsesPerUser, setMaxUsesPerUser] = useState("");
  const [validFrom, setValidFrom] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [active, setActive] = useState(true);
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Desactivar desde la fila de la tabla: el AlertDialog vive a nivel de
  // página y se controla con este estado (no hay DropdownMenu en esta
  // página — las acciones de fila son botones inline simples — así que no
  // aplica el gotcha de anidar el trigger dentro de un menú; igual se deja
  // sin Trigger propio para poder mantener el diálogo abierto mientras la
  // mutación está en curso y mostrar el error inline sin cerrarlo).
  const [deactivateTarget, setDeactivateTarget] = useState<Coupon | null>(null);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  // El Sheet de edición y el AlertDialog de desactivación no tienen Trigger
  // propio (se abren por estado desde un botón de fila), así que Radix no
  // tiene a dónde devolver el foco al cerrarse y éste caería en <body>.
  // Guardamos el botón "Editar" de cada fila y restauramos el foco a mano en
  // onCloseAutoFocus.
  const editButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  // Ancla de foco estable: tras desactivar+recargar, isLoading desmonta la
  // tabla brevemente (ver comentario en handleConfirmDeactivate), así que
  // redirigimos el foco a este botón, que siempre está montado.
  const newCouponButtonRef = useRef<HTMLButtonElement | null>(null);

  function loadCoupons() {
    if (sessionStatus !== "authenticated") return;
    setIsLoading(true);
    setError(null);
    getCoupons(session.accessToken)
      .then((data) => setCoupons(data))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar los cupones.");
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (!isAdmin) return;
    const timeoutId = setTimeout(() => loadCoupons(), 0);
    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  function resetForm() {
    setEditingId(null);
    setCode("");
    setDiscountType("PERCENTAGE");
    setDiscountValue("");
    setMinOrderAmountCents("");
    setMaxTotalUses("");
    setMaxUsesPerUser("");
    setValidFrom("");
    setValidUntil("");
    setActive(true);
    setFormError(null);
  }

  function openCreate() {
    resetForm();
    // Este Sheet tiene su propio SheetTrigger, así que Radix ya sabe devolver
    // el foco a este botón al cerrarse; limpiamos el ref para no pisar ese
    // comportamiento con el foco de una edición anterior (sin trigger propio).
    returnFocusRef.current = null;
    setIsFormOpen(true);
  }

  function startEdit(coupon: Coupon) {
    setEditingId(coupon.id);
    setCode(coupon.code);
    setDiscountType(coupon.discountType);
    setDiscountValue(String(coupon.discountValue));
    setMinOrderAmountCents(
      coupon.minOrderAmountCents != null ? String(coupon.minOrderAmountCents) : "",
    );
    setMaxTotalUses(coupon.maxTotalUses != null ? String(coupon.maxTotalUses) : "");
    setMaxUsesPerUser(coupon.maxUsesPerUser != null ? String(coupon.maxUsesPerUser) : "");
    setValidFrom(toDatetimeLocalValue(coupon.validFrom));
    setValidUntil(toDatetimeLocalValue(coupon.validUntil));
    setActive(coupon.active);
    setFormError(null);
    setIsFormOpen(true);
  }

  function closeForm() {
    setIsFormOpen(false);
    resetForm();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setFormError(null);
    setIsSaving(true);
    try {
      const input: CreateCouponInput = {
        code,
        discountType,
        discountValue: Number(discountValue),
        minOrderAmountCents: minOrderAmountCents === "" ? undefined : Number(minOrderAmountCents),
        maxTotalUses: maxTotalUses === "" ? undefined : Number(maxTotalUses),
        maxUsesPerUser: maxUsesPerUser === "" ? undefined : Number(maxUsesPerUser),
        validFrom: fromDatetimeLocalValue(validFrom),
        validUntil: fromDatetimeLocalValue(validUntil),
        active,
      };
      if (editingId) {
        await updateCoupon(session.accessToken, editingId, input);
      } else {
        await createCoupon(session.accessToken, input);
      }
      // Se limpia antes de cerrar (onCloseAutoFocus lee este ref): loadCoupons()
      // desmonta la tabla (isLoading=true) antes de que termine la animación de
      // cierre del Sheet, dejando el ref apuntando a un botón "Editar" ya
      // desmontado. Al quedar en null, onCloseAutoFocus cae al comportamiento
      // por defecto de Radix, que devuelve el foco al SheetTrigger ("Nuevo cupón").
      returnFocusRef.current = null;
      closeForm();
      loadCoupons();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar el cupón.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleActivate(coupon: Coupon) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setError(null);
    setTogglingId(coupon.id);
    try {
      await updateCoupon(session.accessToken, coupon.id, { active: true });
      loadCoupons();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo activar el cupón.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDeactivate() {
    if (!isAdmin || sessionStatus !== "authenticated" || !deactivateTarget) return;
    setDeactivateError(null);
    setIsDeactivating(true);
    try {
      await updateCoupon(session.accessToken, deactivateTarget.id, { active: false });
      // Se reasigna antes de cerrar el diálogo (onCloseAutoFocus lee este ref):
      // el botón "Desactivar" de la fila cambiará a "Activar" tras
      // loadCoupons() (y la tabla se desmonta brevemente por isLoading=true).
      returnFocusRef.current = newCouponButtonRef.current;
      setDeactivateTarget(null);
      loadCoupons();
    } catch (err) {
      setDeactivateError(err instanceof Error ? err.message : "No se pudo desactivar el cupón.");
    } finally {
      setIsDeactivating(false);
    }
  }

  if (sessionStatus === "loading") {
    return <p className="text-sm text-muted-foreground">Cargando...</p>;
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Inicia sesión para administrar cupones.</p>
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

  const list = coupons ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-end gap-4">
        <Sheet
          open={isFormOpen}
          onOpenChange={(open) => {
            if (open) setIsFormOpen(true);
            else closeForm();
          }}
        >
          <SheetTrigger asChild>
            <Button type="button" ref={newCouponButtonRef} onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo cupón
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="w-full data-[side=right]:sm:max-w-xl"
            onCloseAutoFocus={(event) => {
              if (returnFocusRef.current) {
                event.preventDefault();
                returnFocusRef.current.focus();
              }
            }}
          >
            <SheetHeader>
              <SheetTitle>{editingId ? "Editar cupón" : "Nuevo cupón"}</SheetTitle>
              <SheetDescription>
                {editingId
                  ? "Actualiza las condiciones del cupón."
                  : "Crea un cupón de descuento nuevo."}
              </SheetDescription>
            </SheetHeader>
            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
            >
              <div className="grid gap-1.5">
                <Label htmlFor="code">Código</Label>
                <Input
                  id="code"
                  type="text"
                  required
                  disabled={!!editingId}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="discountType">Tipo de descuento</Label>
                <select
                  id="discountType"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
                  className={NATIVE_CONTROL_CLASS}
                >
                  <option value="PERCENTAGE">Porcentaje</option>
                  <option value="FIXED_AMOUNT">Monto fijo</option>
                </select>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="discountValue">
                  {discountType === "PERCENTAGE" ? "Porcentaje (1-100)" : "Monto (céntimos de PEN)"}
                </Label>
                <Input
                  id="discountValue"
                  type="number"
                  min={1}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="minOrderAmountCents">Monto mínimo (céntimos, opcional)</Label>
                <Input
                  id="minOrderAmountCents"
                  type="number"
                  min={0}
                  value={minOrderAmountCents}
                  onChange={(e) => setMinOrderAmountCents(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="maxTotalUses">Usos totales (vacío = ilimitado)</Label>
                <Input
                  id="maxTotalUses"
                  type="number"
                  min={1}
                  value={maxTotalUses}
                  onChange={(e) => setMaxTotalUses(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="maxUsesPerUser">Usos por usuario (vacío = ilimitado)</Label>
                <Input
                  id="maxUsesPerUser"
                  type="number"
                  min={1}
                  value={maxUsesPerUser}
                  onChange={(e) => setMaxUsesPerUser(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="validFrom">Válido desde</Label>
                <Input
                  id="validFrom"
                  type="datetime-local"
                  required
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="validUntil">Válido hasta</Label>
                <Input
                  id="validUntil"
                  type="datetime-local"
                  required
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  id="active"
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  className="h-4 w-4 rounded border-input"
                />
                <Label htmlFor="active" className="font-normal">
                  Activo
                </Label>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={isSaving}>
                  {editingId ? "Guardar cambios" : "Crear cupón"}
                </Button>
                <Button type="button" variant="outline" onClick={closeForm}>
                  Cancelar
                </Button>
              </div>
              {formError && <p className="text-sm text-destructive">{formError}</p>}
            </form>
          </SheetContent>
        </Sheet>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Cargando cupones...</p>}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="coupons-empty"
          className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground"
        >
          No hay cupones registrados.
        </div>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Código</TableHead>
                <TableHead>Descuento</TableHead>
                <TableHead>Monto mínimo</TableHead>
                <TableHead>Usos</TableHead>
                <TableHead>Máx. por usuario</TableHead>
                <TableHead>Vigencia</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((coupon) => (
                <TableRow key={coupon.id} data-testid="coupon-row">
                  <TableCell>
                    <Badge className="font-mono">{coupon.code}</Badge>
                  </TableCell>
                  <TableCell className="text-foreground">{formatDiscount(coupon)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {coupon.minOrderAmountCents != null
                      ? formatMoneyCents(coupon.minOrderAmountCents)
                      : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {coupon.usedCount} / {coupon.maxTotalUses ?? "∞"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {coupon.maxUsesPerUser ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(coupon.validFrom)} → {formatDateTime(coupon.validUntil)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={coupon.active ? "secondary" : "outline"}
                      className={
                        coupon.active
                          ? "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400"
                          : "text-muted-foreground"
                      }
                    >
                      {coupon.active ? "Activo" : "Inactivo"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        ref={(node) => {
                          if (node) editButtonRefs.current.set(coupon.id, node);
                          else editButtonRefs.current.delete(coupon.id);
                        }}
                        onClick={() => {
                          returnFocusRef.current = editButtonRefs.current.get(coupon.id) ?? null;
                          startEdit(coupon);
                        }}
                      >
                        Editar
                      </Button>
                      {coupon.active ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            returnFocusRef.current =
                              editButtonRefs.current.get(coupon.id) ?? null;
                            setDeactivateError(null);
                            setDeactivateTarget(coupon);
                          }}
                        >
                          Desactivar
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={togglingId === coupon.id}
                          onClick={() => void handleActivate(coupon)}
                        >
                          Activar
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog
        open={deactivateTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeactivateTarget(null);
            setDeactivateError(null);
          }
        }}
      >
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusRef.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>¿Desactivar “{deactivateTarget?.code}”?</AlertDialogTitle>
            <AlertDialogDescription>
              El cupón dejará de poder aplicarse en el carrito. Podrás reactivarlo más adelante.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deactivateError && <p className="text-sm text-destructive">{deactivateError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeactivating}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeactivating}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDeactivate();
              }}
            >
              {isDeactivating ? "Desactivando..." : "Desactivar cupón"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
