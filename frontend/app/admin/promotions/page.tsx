"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Plus } from "lucide-react";
import {
  getPromotions,
  createPromotion,
  updatePromotion,
  getCategories,
  type Promotion,
  type PromotionDiscountType,
  type PromotionScopeType,
  type CreatePromotionInput,
  type Category,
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

// T100 — panel admin: gestión de promociones automáticas (US7). Mismo
// patrón de auth client-side y de CRUD/Sheet/AlertDialog con foco
// controlado por estado que admin/coupons/page.tsx (Task 18, referencia
// principal). Shape { id, name, discountType, discountValue, scopeType,
// productId, brand, categoryId, validFrom, validUntil, active } confirmado
// contra frontend/lib/api-client.ts (T098). No hay DELETE — desactivar/
// reactivar es PATCH { active } igual que Coupon, así que "Desactivar" pasa
// por AlertDialog de confirmación (acción con efecto real, reversible) y
// "Activar" es una acción neutra que se dispara directo.
//
// Clases compartidas para los <select> nativos (tipo de descuento, alcance,
// categoría), que no tienen primitiva shadcn instalada: mismos tokens que
// <Input> (ver admin/coupons/page.tsx NATIVE_CONTROL_CLASS).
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

function formatDiscount(promotion: Promotion): string {
  if (promotion.discountType === "PERCENTAGE") {
    return `${promotion.discountValue}%`;
  }
  return formatMoneyCents(promotion.discountValue);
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

function formatScope(promotion: Promotion, categoryNameById: Map<string, string>): string {
  switch (promotion.scopeType) {
    case "PRODUCT":
      return `Producto: ${promotion.productId ?? "—"}`;
    case "BRAND":
      return `Marca: ${promotion.brand ?? "—"}`;
    case "CATEGORY": {
      const id = promotion.categoryId ?? "";
      const name = categoryNameById.get(id);
      return `Categoría: ${name ?? id ?? "—"}`;
    }
    default:
      return "—";
  }
}

export default function AdminPromotionsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = sessionStatus === "authenticated" && session?.role === "ADMIN";

  const [promotions, setPromotions] = useState<Promotion[] | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [discountType, setDiscountType] = useState<PromotionDiscountType>("PERCENTAGE");
  const [discountValue, setDiscountValue] = useState("");
  const [scopeType, setScopeType] = useState<PromotionScopeType>("PRODUCT");
  const [productId, setProductId] = useState("");
  const [brand, setBrand] = useState("");
  const [categoryId, setCategoryId] = useState("");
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
  const [deactivateTarget, setDeactivateTarget] = useState<Promotion | null>(null);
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
  const newPromotionButtonRef = useRef<HTMLButtonElement | null>(null);

  function loadPromotions() {
    if (sessionStatus !== "authenticated") return;
    setIsLoading(true);
    setError(null);
    getPromotions(session.accessToken)
      .then((data) => setPromotions(data))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar las promociones.");
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (!isAdmin) return;
    const timeoutId = setTimeout(() => loadPromotions(), 0);
    getCategories()
      .then((data) => setCategories(data))
      .catch(() => {
        // No bloqueante: si falla, el <select> de categoría queda vacío y el
        // admin puede reintentar recargando la página.
      });
    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  const categoryNameById = new Map(categories.map((c) => [c.id, c.name]));

  function resetForm() {
    setEditingId(null);
    setName("");
    setDiscountType("PERCENTAGE");
    setDiscountValue("");
    setScopeType("PRODUCT");
    setProductId("");
    setBrand("");
    setCategoryId("");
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

  function startEdit(promotion: Promotion) {
    setEditingId(promotion.id);
    setName(promotion.name);
    setDiscountType(promotion.discountType);
    setDiscountValue(String(promotion.discountValue));
    setScopeType(promotion.scopeType);
    setProductId(promotion.productId ?? "");
    setBrand(promotion.brand ?? "");
    setCategoryId(promotion.categoryId ?? "");
    setValidFrom(toDatetimeLocalValue(promotion.validFrom));
    setValidUntil(toDatetimeLocalValue(promotion.validUntil));
    setActive(promotion.active);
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
      const input: CreatePromotionInput = {
        name,
        discountType,
        discountValue: Number(discountValue),
        scopeType,
        // Solo se envía el campo de alcance relevante al scopeType elegido,
        // para no arrastrar valores obsoletos si el admin cambió de scope
        // mientras editaba.
        ...(scopeType === "PRODUCT" ? { productId } : {}),
        ...(scopeType === "BRAND" ? { brand } : {}),
        ...(scopeType === "CATEGORY" ? { categoryId } : {}),
        validFrom: fromDatetimeLocalValue(validFrom),
        validUntil: fromDatetimeLocalValue(validUntil),
        active,
      };
      if (editingId) {
        await updatePromotion(session.accessToken, editingId, input);
      } else {
        await createPromotion(session.accessToken, input);
      }
      // Se limpia antes de cerrar (onCloseAutoFocus lee este ref):
      // loadPromotions() desmonta la tabla (isLoading=true) antes de que
      // termine la animación de cierre del Sheet, dejando el ref apuntando a
      // un botón "Editar" ya desmontado. Al quedar en null, onCloseAutoFocus
      // cae al comportamiento por defecto de Radix, que devuelve el foco al
      // SheetTrigger ("Nueva promoción").
      returnFocusRef.current = null;
      closeForm();
      loadPromotions();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar la promoción.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleActivate(promotion: Promotion) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setError(null);
    setTogglingId(promotion.id);
    try {
      await updatePromotion(session.accessToken, promotion.id, { active: true });
      loadPromotions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo activar la promoción.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDeactivate() {
    if (!isAdmin || sessionStatus !== "authenticated" || !deactivateTarget) return;
    setDeactivateError(null);
    setIsDeactivating(true);
    try {
      await updatePromotion(session.accessToken, deactivateTarget.id, { active: false });
      // Se reasigna antes de cerrar el diálogo (onCloseAutoFocus lee este
      // ref): el botón "Desactivar" de la fila cambiará a "Activar" tras
      // loadPromotions() (y la tabla se desmonta brevemente por
      // isLoading=true).
      returnFocusRef.current = newPromotionButtonRef.current;
      setDeactivateTarget(null);
      loadPromotions();
    } catch (err) {
      setDeactivateError(
        err instanceof Error ? err.message : "No se pudo desactivar la promoción.",
      );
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
        <p className="text-sm text-muted-foreground">Inicia sesión para administrar promociones.</p>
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

  const list = promotions ?? [];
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
            <Button type="button" ref={newPromotionButtonRef} onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva promoción
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
            onCloseAutoFocus={(event) => {
              if (returnFocusRef.current) {
                event.preventDefault();
                returnFocusRef.current.focus();
              }
            }}
          >
            <SheetHeader>
              <SheetTitle>{editingId ? "Editar promoción" : "Nueva promoción"}</SheetTitle>
              <SheetDescription>
                {editingId
                  ? "Actualiza las condiciones de la promoción."
                  : "Crea una promoción automática nueva."}
              </SheetDescription>
            </SheetHeader>
            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4"
            >
              <div className="grid gap-1.5">
                <Label htmlFor="name">Nombre</Label>
                <Input
                  id="name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="discountType">Tipo de descuento</Label>
                <select
                  id="discountType"
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as PromotionDiscountType)}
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
                  className="font-mono"
                />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="scopeType">Alcance</Label>
                <select
                  id="scopeType"
                  value={scopeType}
                  onChange={(e) => setScopeType(e.target.value as PromotionScopeType)}
                  className={NATIVE_CONTROL_CLASS}
                >
                  <option value="PRODUCT">Producto</option>
                  <option value="BRAND">Marca</option>
                  <option value="CATEGORY">Categoría</option>
                </select>
              </div>
              {scopeType === "PRODUCT" && (
                <div className="grid gap-1.5">
                  <Label htmlFor="productId">ID del producto</Label>
                  <Input
                    id="productId"
                    type="text"
                    required
                    value={productId}
                    onChange={(e) => setProductId(e.target.value)}
                    placeholder="uuid del producto"
                  />
                </div>
              )}
              {scopeType === "BRAND" && (
                <div className="grid gap-1.5">
                  <Label htmlFor="brand">Marca</Label>
                  <Input
                    id="brand"
                    type="text"
                    required
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    placeholder="ej. TechBrand"
                  />
                </div>
              )}
              {scopeType === "CATEGORY" && (
                <div className="grid gap-1.5">
                  <Label htmlFor="categoryId">Categoría</Label>
                  <select
                    id="categoryId"
                    required
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className={NATIVE_CONTROL_CLASS}
                  >
                    <option value="" disabled>
                      Selecciona una categoría
                    </option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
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
                  Activa
                </Label>
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={isSaving}>
                  {editingId ? "Guardar cambios" : "Crear promoción"}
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

      {isLoading && <p className="text-sm text-muted-foreground">Cargando promociones...</p>}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="promotions-empty"
          className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground"
        >
          No hay promociones registradas.
        </div>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Descuento</TableHead>
                <TableHead>Alcance</TableHead>
                <TableHead>Vigencia</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((promotion) => (
                <TableRow key={promotion.id} data-testid="promotion-row">
                  <TableCell className="text-foreground">{promotion.name}</TableCell>
                  <TableCell className="font-mono text-foreground">
                    {formatDiscount(promotion)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatScope(promotion, categoryNameById)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateTime(promotion.validFrom)} → {formatDateTime(promotion.validUntil)}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={promotion.active ? "secondary" : "outline"}
                      className={
                        promotion.active
                          ? "bg-success/10 text-success dark:bg-success/20"
                          : "text-muted-foreground"
                      }
                    >
                      {promotion.active ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        ref={(node) => {
                          if (node) editButtonRefs.current.set(promotion.id, node);
                          else editButtonRefs.current.delete(promotion.id);
                        }}
                        onClick={() => {
                          returnFocusRef.current =
                            editButtonRefs.current.get(promotion.id) ?? null;
                          startEdit(promotion);
                        }}
                      >
                        Editar
                      </Button>
                      {promotion.active ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            returnFocusRef.current =
                              editButtonRefs.current.get(promotion.id) ?? null;
                            setDeactivateError(null);
                            setDeactivateTarget(promotion);
                          }}
                        >
                          Desactivar
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={togglingId === promotion.id}
                          onClick={() => void handleActivate(promotion)}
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
            <AlertDialogTitle>¿Desactivar “{deactivateTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              La promoción dejará de aplicarse en el catálogo. Podrás reactivarla más adelante.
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
              {isDeactivating ? "Desactivando..." : "Desactivar promoción"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
