"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  type Category,
} from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { TableSkeletonRows } from "@/components/ui/table-skeleton";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// T075 — panel admin: gestión de categorías (US4, FR-002/FR-036 área admin).
// Mismo patrón de auth client-side que admin/audit-log/page.tsx (useSession
// + fetch en useEffect + loading/error/empty states); no existe todavía
// frontend/app/admin/layout.tsx que centralice el check de rol ADMIN, así
// que se repite aquí. Shape de Category { id, name, slug } confirmado
// contra backend/src/categories/categories.controller.ts.
export default function AdminCategoriesPage() {
  const { data: session, status: sessionStatus } = useSession();
  const isAdmin = sessionStatus === "authenticated" && session?.role === "ADMIN";

  const [categories, setCategories] = useState<Category[] | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [isFormOpen, setIsFormOpen] = useState(false);

  // Borrado desde la fila de la tabla: el AlertDialog vive a nivel de página y
  // se controla con este estado en vez de anidar el trigger dentro del
  // DropdownMenu (el menú se desmonta al seleccionar y se llevaría el diálogo).
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // El Sheet de edición y el AlertDialog de borrado de fila no tienen Trigger
  // propio (se abren por estado desde un DropdownMenuItem), así que Radix no
  // tiene a dónde devolver el foco al cerrarse y éste caería en <body>.
  // Guardamos el botón kebab de cada fila y restauramos el foco a mano en
  // onCloseAutoFocus.
  const kebabButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  // Ancla de foco estable: tras un borrado exitoso la fila (y su kebab)
  // desaparece del DOM, así que redirigimos el foco a este botón, que siempre
  // está montado.
  const newCategoryButtonRef = useRef<HTMLButtonElement | null>(null);

  function loadCategories() {
    setIsLoading(true);
    setError(null);
    getCategories()
      .then((data) => setCategories(data))
      .catch((err) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar las categorías.");
      })
      .finally(() => setIsLoading(false));
  }

  useEffect(() => {
    if (!isAdmin) return;
    const timeoutId = setTimeout(() => loadCategories(), 0);
    return () => clearTimeout(timeoutId);
  }, [isAdmin]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setSlug("");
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

  function startEdit(category: Category) {
    setEditingId(category.id);
    setName(category.name);
    setSlug(category.slug);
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
        await updateCategory(session.accessToken, editingId, { name, slug });
      } else {
        await createCategory(session.accessToken, { name, slug });
      }
      // Se limpia antes de cerrar (onCloseAutoFocus lee este ref): loadCategories()
      // desmonta la tabla (isLoading=true) antes de que termine la animación de
      // cierre del Sheet, dejando el ref apuntando a un botón kebab ya desmontado.
      // Al quedar en null, onCloseAutoFocus cae al comportamiento por defecto de
      // Radix, que devuelve el foco al SheetTrigger ("Nueva categoría").
      returnFocusRef.current = null;
      closeForm();
      loadCategories();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar la categoría.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!isAdmin || sessionStatus !== "authenticated" || !deleteTarget) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteCategory(session.accessToken, deleteTarget.id);
      if (editingId === deleteTarget.id) resetForm();
      // Se reasigna antes de cerrar el diálogo (onCloseAutoFocus lee este ref):
      // el kebab de la fila borrada dejará de existir tras loadCategories().
      returnFocusRef.current = newCategoryButtonRef.current;
      setDeleteTarget(null);
      loadCategories();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "No se pudo eliminar la categoría.");
    } finally {
      setIsDeleting(false);
    }
  }

  if (sessionStatus === "loading") {
    return <Skeleton className="h-9 w-40" />;
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Inicia sesión para administrar categorías.</p>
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

  const list = categories ?? [];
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
            <Button type="button" ref={newCategoryButtonRef} onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva categoría
            </Button>
          </SheetTrigger>
          <SheetContent
            side="right"
            className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg"
            onCloseAutoFocus={(event) => {
              if (returnFocusRef.current) {
                event.preventDefault();
                returnFocusRef.current.focus();
              }
            }}
          >
            <SheetHeader>
              <SheetTitle>{editingId ? "Editar categoría" : "Nueva categoría"}</SheetTitle>
              <SheetDescription>
                {editingId
                  ? "Actualiza el nombre y el slug de la categoría."
                  : "Crea una categoría nueva para agrupar productos."}
              </SheetDescription>
            </SheetHeader>
            <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4">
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
                <Label htmlFor="slug">Slug</Label>
                <Input
                  id="slug"
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={isSaving}>
                  {editingId ? "Guardar cambios" : "Crear categoría"}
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

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="categories-empty"
          className="liquid-glass rounded-xl border border-dashed border-border/80 bg-card/45 p-10 text-center text-sm text-muted-foreground"
        >
          No hay categorías registradas.
        </div>
      )}

      {!error && (isLoading || !isEmpty) && (
        <div className="liquid-glass overflow-hidden rounded-xl border border-border/80 bg-card/45">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead className="text-right">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? <TableSkeletonRows cols={3} /> : null}
              {list.map((category) => (
                <TableRow key={category.id} data-testid="category-row">
                  <TableCell className="font-medium text-foreground">{category.name}</TableCell>
                  <TableCell className="font-mono text-xs text-muted-foreground">
                    {category.slug}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Acciones de ${category.name}`}
                          ref={(node) => {
                            if (node) kebabButtonRefs.current.set(category.id, node);
                            else kebabButtonRefs.current.delete(category.id);
                          }}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onSelect={() => {
                            returnFocusRef.current =
                              kebabButtonRefs.current.get(category.id) ?? null;
                            startEdit(category);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                          Editar
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => {
                            returnFocusRef.current =
                              kebabButtonRefs.current.get(category.id) ?? null;
                            setDeleteError(null);
                            setDeleteTarget(category);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                          Eliminar
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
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
            <AlertDialogTitle>¿Eliminar “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la categoría. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && <p className="text-sm text-destructive">{deleteError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmDelete();
              }}
            >
              {isDeleting ? "Eliminando..." : "Eliminar categoría"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
