"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Plus } from "lucide-react";
import {
  getPickupLocations,
  createPickupLocation,
  updatePickupLocation,
  type PickupLocation,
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

// T075 — panel admin: gestión de sucursales/pickup locations (US4). Mismo
// patrón de auth client-side y de CRUD/Sheet/AlertDialog con foco
// controlado por estado que admin/coupons/page.tsx y
// admin/promotions/page.tsx (Tasks 18/19, referencia principal). Shape
// { id, name, address, active } confirmado contra
// backend/src/pickup-locations/pickup-locations.controller.ts +
// frontend/lib/api-client.ts (T075). No hay DELETE (comentario T070 en el
// controller: solo @Get/@Post/@Patch, sin @Delete; tampoco existe una
// deletePickupLocation en api-client.ts) — desactivar/reactivar es PATCH
// { active }, igual que Coupon y Promotion. Por eso "Desactivar" (acción
// con efecto real, reversible) pasa por AlertDialog de confirmación y
// "Activar" es una acción neutra que se dispara directo, sin diálogo.
export default function AdminPickupLocationsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = sessionStatus === "authenticated" && session?.role === "ADMIN";

  const [locations, setLocations] = useState<PickupLocation[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Desactivar desde la fila de la tabla: el AlertDialog vive a nivel de
  // página y se controla con este estado (no hay DropdownMenu en esta
  // página — las acciones de fila son botones inline simples — así que no
  // aplica el gotcha de anidar el trigger dentro de un menú; igual se deja
  // sin Trigger propio para poder mantener el diálogo abierto mientras la
  // mutación está en curso y mostrar el error inline sin cerrarlo).
  const [deactivateTarget, setDeactivateTarget] = useState<PickupLocation | null>(null);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [isDeactivating, setIsDeactivating] = useState(false);

  // El Sheet de edición y el AlertDialog de desactivación no tienen Trigger
  // propio (se abren por estado desde un botón de fila), así que Radix no
  // tiene a dónde devolver el foco al cerrarse y éste caería en <body>.
  // Guardamos el botón "Editar" de cada fila y restauramos el foco a mano en
  // onCloseAutoFocus.
  const editButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  // Ancla de foco estable: tras guardar/desactivar+recargar, isLoading
  // desmonta la tabla brevemente, así que redirigimos el foco a este botón,
  // que siempre está montado.
  const newLocationButtonRef = useRef<HTMLButtonElement | null>(null);

  function loadLocations() {
    setIsLoading(true);
    setError(null);
    getPickupLocations()
      .then((data) => setLocations(data))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar las sucursales.");
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (!isAdmin) return;
    const timeoutId = setTimeout(() => loadLocations(), 0);
    return () => clearTimeout(timeoutId);
  }, [isAdmin]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setAddress("");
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

  function startEdit(location: PickupLocation) {
    setEditingId(location.id);
    setName(location.name);
    setAddress(location.address);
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
      if (editingId) {
        await updatePickupLocation(session.accessToken, editingId, { name, address });
      } else {
        await createPickupLocation(session.accessToken, { name, address });
      }
      // Se reasigna antes de cerrar el diálogo (onCloseAutoFocus lee este
      // ref): loadLocations() desmonta la tabla (isLoading=true) antes de
      // que termine la animación de cierre del Sheet, dejando el ref
      // apuntando a un botón "Editar" ya desmontado si esto fue una
      // edición. A diferencia del solo-create, aquí SÍ redirigimos siempre
      // al ancla estable (no lo dejamos en null) porque también cubre el
      // flujo de edición, donde no hay SheetTrigger propio detrás del botón
      // "Editar" de la fila.
      returnFocusRef.current = newLocationButtonRef.current;
      closeForm();
      loadLocations();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar la sucursal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleActivate(location: PickupLocation) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setError(null);
    setTogglingId(location.id);
    try {
      await updatePickupLocation(session.accessToken, location.id, { active: true });
      loadLocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo activar la sucursal.");
    } finally {
      setTogglingId(null);
    }
  }

  async function handleConfirmDeactivate() {
    if (!isAdmin || sessionStatus !== "authenticated" || !deactivateTarget) return;
    setDeactivateError(null);
    setIsDeactivating(true);
    try {
      await updatePickupLocation(session.accessToken, deactivateTarget.id, { active: false });
      // Se reasigna antes de cerrar el diálogo (onCloseAutoFocus lee este
      // ref): el botón "Desactivar" de la fila cambiará a "Activar" tras
      // loadLocations() (y la tabla se desmonta brevemente por
      // isLoading=true).
      returnFocusRef.current = newLocationButtonRef.current;
      setDeactivateTarget(null);
      loadLocations();
    } catch (err) {
      setDeactivateError(
        err instanceof Error ? err.message : "No se pudo desactivar la sucursal.",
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
        <p className="text-sm text-muted-foreground">Inicia sesión para administrar sucursales.</p>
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

  const list = locations ?? [];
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
            <Button type="button" ref={newLocationButtonRef} onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva ubicación de retiro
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
              <SheetTitle>{editingId ? "Editar sucursal" : "Nueva sucursal"}</SheetTitle>
              <SheetDescription>
                {editingId
                  ? "Actualiza los datos de la sucursal."
                  : "Crea una nueva sucursal para retiro en tienda."}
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
                <Label htmlFor="address">Dirección</Label>
                <Input
                  id="address"
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={isSaving}>
                  {editingId ? "Guardar cambios" : "Crear sucursal"}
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

      {isLoading && <p className="text-sm text-muted-foreground">Cargando sucursales...</p>}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="pickup-locations-empty"
          className="rounded-lg border border-dashed border-border p-10 text-center text-sm text-muted-foreground"
        >
          No hay sucursales registradas.
        </div>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Dirección</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((location) => (
                <TableRow key={location.id} data-testid="pickup-location-row">
                  <TableCell className="text-foreground">{location.name}</TableCell>
                  <TableCell className="text-muted-foreground">{location.address}</TableCell>
                  <TableCell>
                    <Badge
                      variant={location.active ? "secondary" : "outline"}
                      className={
                        location.active
                          ? "bg-success/10 text-success dark:bg-success/20"
                          : "text-muted-foreground"
                      }
                    >
                      {location.active ? "Activa" : "Inactiva"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        ref={(node) => {
                          if (node) editButtonRefs.current.set(location.id, node);
                          else editButtonRefs.current.delete(location.id);
                        }}
                        onClick={() => {
                          returnFocusRef.current =
                            editButtonRefs.current.get(location.id) ?? null;
                          startEdit(location);
                        }}
                      >
                        Editar
                      </Button>
                      {location.active ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            returnFocusRef.current =
                              editButtonRefs.current.get(location.id) ?? null;
                            setDeactivateError(null);
                            setDeactivateTarget(location);
                          }}
                        >
                          Desactivar
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={togglingId === location.id}
                          onClick={() => void handleActivate(location)}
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
              La sucursal dejará de estar disponible como opción de retiro en el checkout. Podrás
              reactivarla más adelante.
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
              {isDeactivating ? "Desactivando..." : "Desactivar sucursal"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
