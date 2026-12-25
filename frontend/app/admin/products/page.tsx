"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { MoreHorizontal, Pencil, Plus, Trash2, X } from "lucide-react";
import {
  getCategories,
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  createVariant,
  updateVariant,
  deleteVariant,
  type Category,
  type Product,
  type ProductVariant,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { getStockStatus, STOCK_BADGE_CLASS, STOCK_STATUS_LABEL } from "@/lib/stock-status";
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
import { TableSkeletonRows } from "@/components/ui/table-skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ImageUpload } from "./components/image-upload";

// T074 — panel admin: gestión de productos/variantes/stock (US4). Mismo
// patrón de auth client-side que admin/audit-log/page.tsx y
// admin/categories/page.tsx (useSession + fetch en useEffect). A diferencia
// de esas dos vistas (solo ADMIN), acá ambos roles de inventario pueden
// gestionar: ADMIN e INVENTORY_MANAGER (backend: products.controller.ts
// @Roles(Role.ADMIN, Role.INVENTORY_MANAGER) en create/update/remove/variants).
const MANAGER_ROLES = new Set(["ADMIN", "INVENTORY_MANAGER"]);

// Clases compartidas para los controles nativos que no tienen primitiva
// shadcn instalada (<select> y <textarea>): mismos tokens que <Input>.
const NATIVE_CONTROL_CLASS =
  "w-full rounded-lg border border-input bg-transparent px-2.5 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function centsToInputValue(cents: number): string {
  return (cents / 100).toFixed(2);
}

function parseCentsInput(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed * 100)) : 0;
}

interface AttributeRow {
  key: string;
  value: string;
}

function attributesToRows(attributes: Record<string, string>): AttributeRow[] {
  const entries = Object.entries(attributes ?? {});
  return entries.length > 0 ? entries.map(([key, value]) => ({ key, value })) : [{ key: "", value: "" }];
}

function rowsToAttributes(rows: AttributeRow[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const row of rows) {
    if (row.key.trim()) result[row.key.trim()] = row.value;
  }
  return result;
}

// --- Fila de variante existente (editable in-place) ---------------------
function VariantRow({
  productId,
  variant,
  accessToken,
  onSaved,
  onDeleted,
}: {
  productId: string;
  variant: ProductVariant;
  accessToken: string;
  onSaved: () => void | Promise<void>;
  onDeleted: () => void | Promise<void>;
}) {
  const [rows, setRows] = useState<AttributeRow[]>(attributesToRows(variant.attributes));
  const [price, setPrice] = useState(centsToInputValue(variant.priceCents));
  const [stock, setStock] = useState(String(variant.stockQuantity));
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateRow(index: number, field: "key" | "value", value: string) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setRows((prev) => [...prev, { key: "", value: "" }]);
  }

  function removeRow(index: number) {
    setRows((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleSave() {
    setError(null);
    setIsSaving(true);
    try {
      await updateVariant(accessToken, productId, variant.id, {
        attributes: rowsToAttributes(rows),
        priceCents: parseCentsInput(price),
        stockQuantity: Math.max(0, Math.trunc(Number(stock) || 0)),
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la variante.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setIsSaving(true);
    try {
      await deleteVariant(accessToken, productId, variant.id);
      await onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la variante.");
      setIsSaving(false);
    }
  }

  return (
    <div data-testid="variant-row" className="rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`variant-price-${variant.id}`} className="text-xs text-muted-foreground">
            Precio (S/)
          </Label>
          <Input
            id={`variant-price-${variant.id}`}
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-28 font-mono"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`variant-stock-${variant.id}`} className="text-xs text-muted-foreground">
            Stock
          </Label>
          <Input
            id={`variant-stock-${variant.id}`}
            type="number"
            min="0"
            step="1"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="w-24 font-mono"
          />
        </div>
        {typeof variant.effectiveStock === "number" && (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Disponible (con holds):</span>
            <span className="font-mono">{variant.effectiveStock}</span>
            <Badge
              variant={
                getStockStatus(variant.effectiveStock) === "out" ? "destructive" : "outline"
              }
              className={STOCK_BADGE_CLASS[getStockStatus(variant.effectiveStock)]}
            >
              {STOCK_STATUS_LABEL[getStockStatus(variant.effectiveStock)]}
            </Badge>
          </div>
        )}
        <div className="ml-auto flex gap-2">
          <Button type="button" size="sm" onClick={handleSave} disabled={isSaving}>
            Guardar
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" size="sm" disabled={isSaving}>
                Eliminar
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>¿Eliminar esta variante?</AlertDialogTitle>
                <AlertDialogDescription>
                  Se eliminará la variante junto con su precio y su stock. Esta acción no se puede
                  deshacer.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction variant="destructive" onClick={() => void handleDelete()}>
                  Eliminar variante
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <div className="mt-4">
        <p className="text-xs font-medium text-muted-foreground">
          Atributos (ej. color, capacidad)
        </p>
        <div className="mt-2 flex flex-col gap-2">
          {rows.map((row, index) => (
            <div key={index} className="flex items-center gap-2">
              <Input
                type="text"
                placeholder="clave"
                aria-label="Clave del atributo"
                value={row.key}
                onChange={(e) => updateRow(index, "key", e.target.value)}
                className="w-32"
              />
              <Input
                type="text"
                placeholder="valor"
                aria-label="Valor del atributo"
                value={row.value}
                onChange={(e) => updateRow(index, "value", e.target.value)}
                className="w-32"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => removeRow(index)}
                aria-label="Quitar atributo"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={addRow} className="w-fit">
            <Plus className="h-4 w-4" />
            Agregar atributo
          </Button>
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}

// --- Formulario de variante nueva -----------------------------------------
function NewVariantForm({
  productId,
  accessToken,
  onCreated,
}: {
  productId: string;
  accessToken: string;
  onCreated: () => void | Promise<void>;
}) {
  const [rows, setRows] = useState<AttributeRow[]>([{ key: "", value: "" }]);
  const [price, setPrice] = useState("0.00");
  const [stock, setStock] = useState("0");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateRow(index: number, field: "key" | "value", value: string) {
    setRows((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function addRow() {
    setRows((prev) => [...prev, { key: "", value: "" }]);
  }

  async function handleCreate() {
    setError(null);
    setIsSaving(true);
    try {
      await createVariant(accessToken, productId, {
        attributes: rowsToAttributes(rows),
        priceCents: parseCentsInput(price),
        stockQuantity: Math.max(0, Math.trunc(Number(stock) || 0)),
      });
      setRows([{ key: "", value: "" }]);
      setPrice("0.00");
      setStock("0");
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la variante.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="rounded-lg border border-dashed border-border p-4">
      <p className="text-xs font-medium text-muted-foreground">Nueva variante</p>
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`new-variant-price-${productId}`} className="text-xs text-muted-foreground">
            Precio (S/)
          </Label>
          <Input
            id={`new-variant-price-${productId}`}
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-28 font-mono"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`new-variant-stock-${productId}`} className="text-xs text-muted-foreground">
            Stock
          </Label>
          <Input
            id={`new-variant-stock-${productId}`}
            type="number"
            min="0"
            step="1"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="w-24 font-mono"
          />
        </div>
        <Button type="button" size="sm" onClick={handleCreate} disabled={isSaving}>
          Agregar variante
        </Button>
      </div>
      <div className="mt-3 flex flex-col gap-2">
        {rows.map((row, index) => (
          <div key={index} className="flex gap-2">
            <Input
              type="text"
              placeholder="clave"
              aria-label="Clave del atributo"
              value={row.key}
              onChange={(e) => updateRow(index, "key", e.target.value)}
              className="w-32"
            />
            <Input
              type="text"
              placeholder="valor"
              aria-label="Valor del atributo"
              value={row.value}
              onChange={(e) => updateRow(index, "value", e.target.value)}
              className="w-32"
            />
          </div>
        ))}
        <Button type="button" variant="ghost" size="sm" onClick={addRow} className="w-fit">
          <Plus className="h-4 w-4" />
          Agregar atributo
        </Button>
      </div>
      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}
    </div>
  );
}

// --- Panel de edición de producto (cuerpo del Sheet) ----------------------
function ProductEditor({
  product,
  categories,
  accessToken,
  onProductSaved,
  onProductDeleted,
  onClose,
}: {
  product: Product;
  categories: Category[];
  accessToken: string;
  onProductSaved: (updated: Product) => void;
  onProductDeleted: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(product.name);
  const [description, setDescription] = useState(product.description ?? "");
  const [brand, setBrand] = useState(product.brand ?? "");
  const [categoryId, setCategoryId] = useState(product.category.id);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    const fresh = await getProduct(product.id);
    if (fresh) onProductSaved(fresh);
  }

  async function handleSaveFields(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const updated = await updateProduct(accessToken, product.id, {
        name,
        description: description || undefined,
        brand: brand || undefined,
        categoryId,
      });
      onProductSaved(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el producto.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDeleteProduct() {
    setError(null);
    try {
      await deleteProduct(accessToken, product.id);
      onProductDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    }
  }

  return (
    <>
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
        <form onSubmit={handleSaveFields} className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="editor-product-name">Nombre</Label>
            <Input
              id="editor-product-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="editor-product-brand">Marca</Label>
            <Input
              id="editor-product-brand"
              type="text"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="editor-product-category">Categoría</Label>
            <select
              id="editor-product-category"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className={`h-8 ${NATIVE_CONTROL_CLASS}`}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="editor-product-description">Descripción</Label>
            <textarea
              id="editor-product-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              className={`py-1.5 ${NATIVE_CONTROL_CLASS}`}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={isSaving}>
              Guardar producto
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive">
                  Eliminar producto
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>¿Eliminar “{product.name}”?</AlertDialogTitle>
                  <AlertDialogDescription>
                    Se eliminará el producto junto con sus variantes y sus fotos. Esta acción no se
                    puede deshacer.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={() => void handleDeleteProduct()}
                  >
                    Eliminar producto
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </form>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Variantes ({product.variants.length})
          </h3>
          <div className="mt-3 flex flex-col gap-3">
            {product.variants.map((variant) => (
              <VariantRow
                key={variant.id}
                productId={product.id}
                variant={variant}
                accessToken={accessToken}
                onSaved={refresh}
                onDeleted={refresh}
              />
            ))}
            <NewVariantForm productId={product.id} accessToken={accessToken} onCreated={refresh} />
          </div>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-foreground">
            Fotos ({product.images.length})
          </h3>
          <div className="mt-3">
            <ImageUpload
              productId={product.id}
              images={product.images}
              accessToken={accessToken}
              onChanged={refresh}
            />
          </div>
        </div>
      </div>

      <SheetFooter className="flex-row justify-end border-t">
        <Button type="button" variant="outline" onClick={onClose}>
          Cerrar
        </Button>
      </SheetFooter>
    </>
  );
}

// --- Formulario de creación de producto -----------------------------------
function NewProductForm({
  categories,
  accessToken,
  onCreated,
  onCancel,
}: {
  categories: Category[];
  accessToken: string;
  onCreated: (product: Product) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [brand, setBrand] = useState("");
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? "");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!categoryId) {
      setError("Selecciona una categoría (crea una en /admin/categories primero).");
      return;
    }
    setError(null);
    setIsSaving(true);
    try {
      const created = await createProduct(accessToken, {
        name,
        description: description || undefined,
        brand: brand || undefined,
        categoryId,
      });
      onCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el producto.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <div className="grid gap-1.5">
        <Label htmlFor="new-product-name">Nombre</Label>
        <Input
          id="new-product-name"
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="new-product-brand">Marca</Label>
        <Input
          id="new-product-brand"
          type="text"
          value={brand}
          onChange={(e) => setBrand(e.target.value)}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="new-product-category">Categoría</Label>
        <select
          id="new-product-category"
          required
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value)}
          className={`h-8 ${NATIVE_CONTROL_CLASS}`}
        >
          <option value="" disabled>
            Selecciona...
          </option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="new-product-description">Descripción</Label>
        <textarea
          id="new-product-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className={`py-1.5 ${NATIVE_CONTROL_CLASS}`}
        />
      </div>
      <div className="flex gap-2">
        <Button type="submit" disabled={isSaving}>
          Crear producto
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

// --- Página principal ------------------------------------------------------
export default function AdminProductsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const canManage =
    sessionStatus === "authenticated" && !!session?.role && MANAGER_ROLES.has(session.role);

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [qInput, setQInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingProductError, setEditingProductError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Borrado desde la fila de la tabla: el AlertDialog vive a nivel de página y
  // se controla con este estado en vez de anidar el trigger dentro del
  // DropdownMenu (el menú se desmonta al seleccionar y se llevaría el diálogo).
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // El Sheet de edición y el AlertDialog de borrado de fila no tienen Trigger
  // (se abren por estado desde un DropdownMenuItem), así que Radix no tiene a
  // dónde devolver el foco al cerrarse y éste caería en <body>. Guardamos el
  // botón kebab de cada fila y restauramos el foco a mano en onCloseAutoFocus.
  const kebabButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const returnFocusRef = useRef<HTMLButtonElement | null>(null);
  // Ancla de foco estable: tras un borrado exitoso la fila (y su kebab)
  // desaparece del DOM, así que redirigimos el foco a este botón, que siempre
  // está montado.
  const newProductButtonRef = useRef<HTMLButtonElement | null>(null);

  const PAGE_SIZE = 20; // fijo en backend/src/products/products.service.ts

  async function loadList() {
    setIsLoading(true);
    setError(null);
    try {
      const data = await getProducts({ q: q || undefined, page });
      setProducts(data.data);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar los productos.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!canManage) return;
    getCategories()
      .then(setCategories)
      .catch(() => undefined);
  }, [canManage]);

  useEffect(() => {
    if (!canManage) return;
    const timeoutId = setTimeout(() => loadList(), 0);
    return () => clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, page, q]);

  useEffect(() => {
    if (!editingProductId) {
      const timeoutId = setTimeout(() => {
        setEditingProduct(null);
        setEditingProductError(null);
      }, 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getProduct(editingProductId)
      .then((p) => {
        if (!cancelled) {
          setEditingProduct(p);
          setEditingProductError(null);
        }
      })
      .catch((err) => {
        // Sin este catch, un 404 o un fallo de red dejaba el Sheet colgado en
        // "Cargando producto..." para siempre, con la promesa rechazada sin
        // manejar. Mismo formato de mensaje que loadList().
        if (!cancelled) {
          setEditingProductError(
            err instanceof Error ? err.message : "No se pudo cargar el producto.",
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [editingProductId]);

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
    setQ(qInput);
  }

  function openEditor(productId: string) {
    setIsCreating(false);
    setEditingProductId(productId);
  }

  function closeEditor() {
    setEditingProductId(null);
  }

  async function handleConfirmDelete() {
    const accessToken = session?.accessToken;
    if (!deleteTarget || !accessToken) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await deleteProduct(accessToken, deleteTarget.id);
      if (editingProductId === deleteTarget.id) closeEditor();
      // Se reasigna antes de cerrar el diálogo (onCloseAutoFocus lee este ref):
      // el kebab de la fila borrada dejará de existir tras loadList().
      returnFocusRef.current = newProductButtonRef.current;
      setDeleteTarget(null);
      await loadList();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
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
        <p className="text-sm text-muted-foreground">Inicia sesión para administrar productos.</p>
        <Button asChild>
          <Link href="/api/auth/signin">Iniciar sesión</Link>
        </Button>
      </div>
    );
  }

  if (!canManage) {
    return (
      <p className="text-sm text-destructive">
        Acceso denegado: esta vista es solo para ADMIN o INVENTORY_MANAGER.
      </p>
    );
  }

  const isEmpty = !isLoading && !error && products.length === 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <form onSubmit={handleSearchSubmit} className="flex items-end gap-2">
          <div className="grid gap-1.5">
            <Label htmlFor="product-search" className="text-xs text-muted-foreground">
              Buscar por nombre
            </Label>
            <Input
              id="product-search"
              type="text"
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              className="w-56"
            />
          </div>
          <Button type="submit" variant="outline">
            Buscar
          </Button>
        </form>

        <Sheet open={isCreating} onOpenChange={setIsCreating}>
          <SheetTrigger asChild>
            <Button type="button" ref={newProductButtonRef}>
              <Plus className="h-4 w-4" />
              Nuevo producto
            </Button>
          </SheetTrigger>
          <SheetContent side="right" className="data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
            <SheetHeader>
              <SheetTitle>Nuevo producto</SheetTitle>
              <SheetDescription>
                Después de crear el producto podrás agregar variantes (precio/stock) y fotos.
              </SheetDescription>
            </SheetHeader>
            <div className="flex-1 overflow-y-auto px-4 pb-4">
              <NewProductForm
                categories={categories}
                accessToken={session.accessToken}
                onCreated={(created) => {
                  setIsCreating(false);
                  setEditingProductId(created.id);
                  loadList();
                }}
                onCancel={() => setIsCreating(false)}
              />
            </div>
          </SheetContent>
        </Sheet>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="products-empty"
          className="liquid-glass rounded-xl border border-dashed border-border/80 bg-card/45 p-10 text-center text-sm text-muted-foreground"
        >
          No hay productos registrados.
        </div>
      )}

      {!error && (isLoading || !isEmpty) && (
        <>
          <div className="liquid-glass overflow-hidden rounded-xl border border-border/80 bg-card/45">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Marca</TableHead>
                  <TableHead>Categoría</TableHead>
                  <TableHead className="text-right">Variantes</TableHead>
                  <TableHead className="text-right">Fotos</TableHead>
                  <TableHead className="text-right">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? <TableSkeletonRows cols={6} /> : null}
                {products.map((product) => (
                  <TableRow key={product.id} data-testid="product-row">
                    <TableCell className="font-medium text-foreground">{product.name}</TableCell>
                    <TableCell className="text-muted-foreground">{product.brand ?? "—"}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{product.category.name}</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">
                      {product.variants.length}
                    </TableCell>
                    <TableCell className="text-right font-mono text-muted-foreground">
                      {product.images.length}
                    </TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Acciones de ${product.name}`}
                            ref={(node) => {
                              if (node) kebabButtonRefs.current.set(product.id, node);
                              else kebabButtonRefs.current.delete(product.id);
                            }}
                          >
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              returnFocusRef.current =
                                kebabButtonRefs.current.get(product.id) ?? null;
                              openEditor(product.id);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                            Editar
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            variant="destructive"
                            onSelect={() => {
                              returnFocusRef.current =
                                kebabButtonRefs.current.get(product.id) ?? null;
                              setDeleteError(null);
                              setDeleteTarget(product);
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

          {!isLoading && (
            <div className="flex items-center justify-between text-sm">
              <p className="text-muted-foreground">
                Página {page} de {totalPages} · {total} producto{total === 1 ? "" : "s"}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                >
                  Anterior
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      <Sheet
        open={editingProductId !== null}
        onOpenChange={(open) => {
          if (!open) closeEditor();
        }}
      >
        <SheetContent
          side="right"
          className="data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            returnFocusRef.current?.focus();
          }}
        >
          <SheetHeader>
            <SheetTitle>
              {editingProduct
                ? `Editando: ${editingProduct.name}`
                : editingProductError
                  ? "No se pudo cargar el producto"
                  : "Cargando producto..."}
            </SheetTitle>
            <SheetDescription>
              Actualiza los datos del producto, sus variantes y sus fotos.
            </SheetDescription>
          </SheetHeader>
          {editingProduct ? (
            <ProductEditor
              product={editingProduct}
              categories={categories}
              accessToken={session.accessToken}
              onProductSaved={(updated) => {
                setEditingProduct(updated);
                // Se reasigna al ancla estable antes de recargar: loadList()
                // desmonta la tabla (isLoading=true), así que el kebab que abrió
                // este editor puede quedar desmontado mientras el Sheet sigue
                // abierto. A diferencia de categories/page.tsx, este Sheet no
                // tiene SheetTrigger propio y su onCloseAutoFocus es incondicional
                // (preventDefault + focus siempre), así que un ref en null no
                // caería al foco por defecto de Radix — quedaría sin destino. Se
                // repunta al botón "Nuevo producto" (mismo ancla que
                // handleConfirmDelete/onProductDeleted usan para el borrado).
                returnFocusRef.current = newProductButtonRef.current;
                loadList();
              }}
              onProductDeleted={() => {
                // Misma razón que en handleConfirmDelete: la fila de origen
                // desaparece, así que el foco vuelve al ancla estable.
                returnFocusRef.current = newProductButtonRef.current;
                closeEditor();
                loadList();
              }}
              onClose={closeEditor}
            />
          ) : editingProductError ? (
            <div className="space-y-3 px-4">
              <p className="text-sm text-destructive">{editingProductError}</p>
              <Button variant="outline" onClick={closeEditor}>
                Cerrar
              </Button>
            </div>
          ) : (
            <div className="space-y-4 px-4">
              <Skeleton className="h-9 w-full" />
              <div className="grid grid-cols-2 gap-3">
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </div>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-9 w-32" />
            </div>
          )}
        </SheetContent>
      </Sheet>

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
              Se eliminará el producto junto con sus variantes y sus fotos. Esta acción no se puede
              deshacer.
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
              {isDeleting ? "Eliminando..." : "Eliminar producto"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
