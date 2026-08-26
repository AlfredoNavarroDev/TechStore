"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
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
import { ImageUpload } from "./components/image-upload";

// T074 — panel admin: gestión de productos/variantes/stock (US4). Mismo
// patrón de auth client-side que admin/audit-log/page.tsx y
// admin/categories/page.tsx (useSession + fetch en useEffect, sin
// admin/layout.tsx compartido todavía). A diferencia de esas dos vistas
// (solo ADMIN), acá ambos roles de inventario pueden gestionar: ADMIN e
// INVENTORY_MANAGER (backend: products.controller.ts @Roles(Role.ADMIN,
// Role.INVENTORY_MANAGER) en create/update/remove/variants).
const MANAGER_ROLES = new Set(["ADMIN", "INVENTORY_MANAGER"]);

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
    if (!confirm("¿Eliminar esta variante?")) return;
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
    <div
      data-testid="variant-row"
      className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
    >
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Precio (S/)
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-28 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Stock
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="mt-1 w-24 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        {typeof variant.effectiveStock === "number" && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Disponible (con holds): {variant.effectiveStock}
          </p>
        )}
        <div className="ml-auto flex gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving}
            className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
          >
            Guardar
          </button>
          <button
            type="button"
            onClick={handleDelete}
            disabled={isSaving}
            className="rounded-md border border-red-300 px-3 py-1.5 text-xs font-medium text-red-600 disabled:opacity-50 dark:border-red-900 dark:text-red-500"
          >
            Eliminar
          </button>
        </div>
      </div>

      <div className="mt-3">
        <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
          Atributos (ej. color, capacidad)
        </p>
        <div className="mt-1 flex flex-col gap-2">
          {rows.map((row, index) => (
            <div key={index} className="flex gap-2">
              <input
                type="text"
                placeholder="clave"
                value={row.key}
                onChange={(e) => updateRow(index, "key", e.target.value)}
                className="w-32 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              <input
                type="text"
                placeholder="valor"
                value={row.value}
                onChange={(e) => updateRow(index, "value", e.target.value)}
                className="w-32 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
              <button
                type="button"
                onClick={() => removeRow(index)}
                aria-label="Quitar atributo"
                className="text-xs text-zinc-400 hover:text-red-600 dark:hover:text-red-500"
              >
                ✕
              </button>
            </div>
          ))}
          <button
            type="button"
            onClick={addRow}
            className="w-fit text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
          >
            + Agregar atributo
          </button>
        </div>
      </div>

      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-500">{error}</p>}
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
    <div className="rounded-md border border-dashed border-zinc-300 p-3 dark:border-zinc-700">
      <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Nueva variante</p>
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Precio (S/)
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="mt-1 w-28 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Stock
          </label>
          <input
            type="number"
            min="0"
            step="1"
            value={stock}
            onChange={(e) => setStock(e.target.value)}
            className="mt-1 w-24 rounded-md border border-zinc-300 bg-white px-2 py-1.5 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <button
          type="button"
          onClick={handleCreate}
          disabled={isSaving}
          className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          Agregar variante
        </button>
      </div>
      <div className="mt-2 flex flex-col gap-2">
        {rows.map((row, index) => (
          <div key={index} className="flex gap-2">
            <input
              type="text"
              placeholder="clave"
              value={row.key}
              onChange={(e) => updateRow(index, "key", e.target.value)}
              className="w-32 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
            <input
              type="text"
              placeholder="valor"
              value={row.value}
              onChange={(e) => updateRow(index, "value", e.target.value)}
              className="w-32 rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
          </div>
        ))}
        <button
          type="button"
          onClick={addRow}
          className="w-fit text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          + Agregar atributo
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-600 dark:text-red-500">{error}</p>}
    </div>
  );
}

// --- Panel de edición/creación de producto --------------------------------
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
    if (!confirm(`¿Eliminar "${product.name}"? Esta acción no se puede deshacer.`)) return;
    setError(null);
    try {
      await deleteProduct(accessToken, product.id);
      onProductDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    }
  }

  return (
    <div className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">
          Editando: {product.name}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
        >
          Cerrar
        </button>
      </div>

      <form onSubmit={handleSaveFields} className="mt-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Nombre
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Marca
          </label>
          <input
            type="text"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Categoría
          </label>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full">
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Descripción
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
          >
            Guardar producto
          </button>
          <button
            type="button"
            onClick={handleDeleteProduct}
            className="rounded-md border border-red-300 px-4 py-2 text-sm font-medium text-red-600 dark:border-red-900 dark:text-red-500"
          >
            Eliminar producto
          </button>
        </div>
      </form>

      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-500">{error}</p>}

      <div className="mt-6">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          Variantes ({product.variants.length})
        </h3>
        <div className="mt-2 flex flex-col gap-3">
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

      <div className="mt-6">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
          Fotos ({product.images.length})
        </h3>
        <div className="mt-2">
          <ImageUpload
            productId={product.id}
            images={product.images}
            accessToken={accessToken}
            onChanged={refresh}
          />
        </div>
      </div>
    </div>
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
    <form
      onSubmit={handleSubmit}
      className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
    >
      <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50">Nuevo producto</h2>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Nombre
          </label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Marca
          </label>
          <input
            type="text"
            value={brand}
            onChange={(e) => setBrand(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Categoría
          </label>
          <select
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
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
        <div className="w-full">
          <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Descripción
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={isSaving}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
          >
            Crear producto
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
          >
            Cancelar
          </button>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-600 dark:text-red-500">{error}</p>}
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
        Después de crear el producto podrás agregar variantes (precio/stock) y fotos.
      </p>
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
  const [isCreating, setIsCreating] = useState(false);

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
      const timeoutId = setTimeout(() => setEditingProduct(null), 0);
      return () => clearTimeout(timeoutId);
    }
    let cancelled = false;
    getProduct(editingProductId).then((p) => {
      if (!cancelled) setEditingProduct(p);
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

  if (sessionStatus === "loading") {
    return (
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Productos</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para administrar productos.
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

  if (!canManage) {
    return (
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Productos</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para ADMIN o INVENTORY_MANAGER.
        </p>
      </div>
    );
  }

  const isEmpty = !isLoading && !error && products.length === 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Productos</h1>
        {!isCreating && !editingProductId && (
          <button
            type="button"
            onClick={() => setIsCreating(true)}
            className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
          >
            Nuevo producto
          </button>
        )}
      </div>

      {isCreating && (
        <div className="mt-6">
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
      )}

      {editingProductId && editingProduct && (
        <div className="mt-6">
          <ProductEditor
            product={editingProduct}
            categories={categories}
            accessToken={session.accessToken}
            onProductSaved={(updated) => {
              setEditingProduct(updated);
              loadList();
            }}
            onProductDeleted={() => {
              closeEditor();
              loadList();
            }}
            onClose={closeEditor}
          />
        </div>
      )}
      {editingProductId && !editingProduct && (
        <p className="mt-6 text-sm text-zinc-500 dark:text-zinc-400">Cargando producto...</p>
      )}

      {!isCreating && !editingProductId && (
        <>
          <form onSubmit={handleSearchSubmit} className="mt-6 flex items-end gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Buscar por nombre
              </label>
              <input
                type="text"
                value={qInput}
                onChange={(e) => setQInput(e.target.value)}
                className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
              />
            </div>
            <button
              type="submit"
              className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
            >
              Buscar
            </button>
          </form>

          {isLoading && (
            <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando productos...</p>
          )}

          {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

          {isEmpty && (
            <p data-testid="products-empty" className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
              No hay productos registrados.
            </p>
          )}

          {!isLoading && !error && !isEmpty && (
            <>
              <div className="mt-8 overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                      <th className="py-2 pr-4">Nombre</th>
                      <th className="py-2 pr-4">Marca</th>
                      <th className="py-2 pr-4">Categoría</th>
                      <th className="py-2 pr-4">Variantes</th>
                      <th className="py-2 pr-4">Fotos</th>
                      <th className="py-2 pr-4">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {products.map((product) => (
                      <tr key={product.id} data-testid="product-row">
                        <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                          {product.name}
                        </td>
                        <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                          {product.brand ?? "—"}
                        </td>
                        <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                          {product.category.name}
                        </td>
                        <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                          {product.variants.length}
                        </td>
                        <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                          {product.images.length}
                        </td>
                        <td className="py-3 pr-4 align-top">
                          <button
                            type="button"
                            onClick={() => openEditor(product.id)}
                            className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
                          >
                            Editar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-6 flex items-center justify-between text-sm">
                <p className="text-zinc-500 dark:text-zinc-400">
                  Página {page} de {totalPages} · {total} producto{total === 1 ? "" : "s"}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="rounded-md border border-zinc-300 px-3 py-1.5 text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    Anterior
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="rounded-md border border-zinc-300 px-3 py-1.5 text-zinc-700 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
