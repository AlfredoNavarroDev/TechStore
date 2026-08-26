"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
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

// T100 — panel admin: gestión de promociones automáticas (US7). Mismo
// patrón de auth client-side y de CRUD inline que admin/coupons/page.tsx
// (T092) y admin/categories/page.tsx (T075). Shape { id, name,
// discountType, discountValue, scopeType, productId, brand, categoryId,
// validFrom, validUntil, active } confirmado contra frontend/lib/api-client.ts
// (T098). No hay DELETE — desactivar/reactivar es PATCH { active } igual que
// Coupon.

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
      resetForm();
      loadPromotions();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar la promoción.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(promotion: Promotion) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setError(null);
    setTogglingId(promotion.id);
    try {
      await updatePromotion(session.accessToken, promotion.id, { active: !promotion.active });
      loadPromotions();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la promoción.");
    } finally {
      setTogglingId(null);
    }
  }

  if (sessionStatus === "loading") {
    return (
      <div className="mx-auto w-full max-w-4xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-4xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Promociones</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para administrar promociones.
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

  if (!isAdmin) {
    return (
      <div className="mx-auto w-full max-w-4xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Promociones</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para administradores.
        </p>
      </div>
    );
  }

  const list = promotions ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Promociones</h1>

      <form
        onSubmit={handleSubmit}
        className="mt-6 flex flex-wrap items-end gap-4 rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
      >
        <div>
          <label
            htmlFor="name"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Nombre
          </label>
          <input
            id="name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="discountType"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Tipo de descuento
          </label>
          <select
            id="discountType"
            value={discountType}
            onChange={(e) => setDiscountType(e.target.value as PromotionDiscountType)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          >
            <option value="PERCENTAGE">Porcentaje</option>
            <option value="FIXED_AMOUNT">Monto fijo</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="discountValue"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            {discountType === "PERCENTAGE" ? "Porcentaje (1-100)" : "Monto (céntimos de PEN)"}
          </label>
          <input
            id="discountValue"
            type="number"
            min={1}
            required
            value={discountValue}
            onChange={(e) => setDiscountValue(e.target.value)}
            className="mt-1 w-40 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="scopeType"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Alcance
          </label>
          <select
            id="scopeType"
            value={scopeType}
            onChange={(e) => setScopeType(e.target.value as PromotionScopeType)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          >
            <option value="PRODUCT">Producto</option>
            <option value="BRAND">Marca</option>
            <option value="CATEGORY">Categoría</option>
          </select>
        </div>
        {scopeType === "PRODUCT" && (
          <div>
            <label
              htmlFor="productId"
              className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
            >
              ID del producto
            </label>
            <input
              id="productId"
              type="text"
              required
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              placeholder="uuid del producto"
              className="mt-1 w-64 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
          </div>
        )}
        {scopeType === "BRAND" && (
          <div>
            <label
              htmlFor="brand"
              className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
            >
              Marca
            </label>
            <input
              id="brand"
              type="text"
              required
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
              placeholder="ej. TechBrand"
              className="mt-1 w-48 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
            />
          </div>
        )}
        {scopeType === "CATEGORY" && (
          <div>
            <label
              htmlFor="categoryId"
              className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
            >
              Categoría
            </label>
            <select
              id="categoryId"
              required
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="mt-1 w-56 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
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
        <div>
          <label
            htmlFor="validFrom"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Válido desde
          </label>
          <input
            id="validFrom"
            type="datetime-local"
            required
            value={validFrom}
            onChange={(e) => setValidFrom(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="validUntil"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Válido hasta
          </label>
          <input
            id="validUntil"
            type="datetime-local"
            required
            value={validUntil}
            onChange={(e) => setValidUntil(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div className="flex items-center gap-2 pb-2">
          <input
            id="active"
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700"
          />
          <label htmlFor="active" className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Activa
          </label>
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          {editingId ? "Guardar cambios" : "Crear promoción"}
        </button>
        {editingId && (
          <button
            type="button"
            onClick={resetForm}
            className="rounded-md border border-zinc-300 px-4 py-2 text-sm text-zinc-700 dark:border-zinc-700 dark:text-zinc-300"
          >
            Cancelar
          </button>
        )}
        {formError && (
          <p className="w-full text-sm text-red-600 dark:text-red-500">{formError}</p>
        )}
      </form>

      {isLoading && (
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando promociones...</p>
      )}

      {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <p
          data-testid="promotions-empty"
          className="mt-10 text-sm text-zinc-500 dark:text-zinc-400"
        >
          No hay promociones registradas.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2 pr-4">Nombre</th>
                <th className="py-2 pr-4">Descuento</th>
                <th className="py-2 pr-4">Alcance</th>
                <th className="py-2 pr-4">Vigencia</th>
                <th className="py-2 pr-4">Estado</th>
                <th className="py-2 pr-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((promotion) => (
                <tr key={promotion.id} data-testid="promotion-row">
                  <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                    {promotion.name}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                    {formatDiscount(promotion)}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {formatScope(promotion, categoryNameById)}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {formatDateTime(promotion.validFrom)} → {formatDateTime(promotion.validUntil)}
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <span
                      className={
                        promotion.active
                          ? "rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-400"
                          : "rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700 dark:bg-red-900/40 dark:text-red-400"
                      }
                    >
                      {promotion.active ? "Activa" : "Inactiva"}
                    </span>
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => startEdit(promotion)}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(promotion)}
                        disabled={togglingId === promotion.id}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        {promotion.active ? "Desactivar" : "Activar"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
