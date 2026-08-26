"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getCoupons,
  createCoupon,
  updateCoupon,
  type Coupon,
  type CouponDiscountType,
  type CreateCouponInput,
} from "@/lib/api-client";

// T092 — panel admin: gestión de cupones (US6). Mismo patrón de auth
// client-side y de CRUD inline que admin/categories/page.tsx y
// admin/pickup-locations/page.tsx. Shape { id, code, discountType,
// discountValue, minOrderAmountCents, maxTotalUses, maxUsesPerUser,
// usedCount, validFrom, validUntil, active } confirmado contra
// frontend/lib/api-client.ts (T089). No hay DELETE — desactivar/reactivar es
// PATCH { active } (data-model.md: "ADMIN puede desactivar sin borrar").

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
      resetForm();
      loadCoupons();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar el cupón.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(coupon: Coupon) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setError(null);
    setTogglingId(coupon.id);
    try {
      await updateCoupon(session.accessToken, coupon.id, { active: !coupon.active });
      loadCoupons();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el cupón.");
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
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Cupones</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para administrar cupones.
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
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Cupones</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para administradores.
        </p>
      </div>
    );
  }

  const list = coupons ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Cupones</h1>

      <form
        onSubmit={handleSubmit}
        className="mt-6 flex flex-wrap items-end gap-4 rounded-md border border-zinc-200 p-4 dark:border-zinc-800"
      >
        <div>
          <label
            htmlFor="code"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Código
          </label>
          <input
            id="code"
            type="text"
            required
            disabled={!!editingId}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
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
            onChange={(e) => setDiscountType(e.target.value as CouponDiscountType)}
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
            className="mt-1 w-36 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="minOrderAmountCents"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Monto mínimo (céntimos, opcional)
          </label>
          <input
            id="minOrderAmountCents"
            type="number"
            min={0}
            value={minOrderAmountCents}
            onChange={(e) => setMinOrderAmountCents(e.target.value)}
            className="mt-1 w-40 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="maxTotalUses"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Usos totales (vacío = ilimitado)
          </label>
          <input
            id="maxTotalUses"
            type="number"
            min={1}
            value={maxTotalUses}
            onChange={(e) => setMaxTotalUses(e.target.value)}
            className="mt-1 w-40 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="maxUsesPerUser"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Usos por usuario (vacío = ilimitado)
          </label>
          <input
            id="maxUsesPerUser"
            type="number"
            min={1}
            value={maxUsesPerUser}
            onChange={(e) => setMaxUsesPerUser(e.target.value)}
            className="mt-1 w-44 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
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
            Activo
          </label>
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          {editingId ? "Guardar cambios" : "Crear cupón"}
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
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando cupones...</p>
      )}

      {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <p data-testid="coupons-empty" className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
          No hay cupones registrados.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2 pr-4">Código</th>
                <th className="py-2 pr-4">Descuento</th>
                <th className="py-2 pr-4">Monto mínimo</th>
                <th className="py-2 pr-4">Usos</th>
                <th className="py-2 pr-4">Máx. por usuario</th>
                <th className="py-2 pr-4">Vigencia</th>
                <th className="py-2 pr-4">Estado</th>
                <th className="py-2 pr-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((coupon) => (
                <tr key={coupon.id} data-testid="coupon-row">
                  <td className="py-3 pr-4 align-top font-mono text-xs text-zinc-900 dark:text-zinc-50">
                    {coupon.code}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                    {formatDiscount(coupon)}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {coupon.minOrderAmountCents != null
                      ? formatMoneyCents(coupon.minOrderAmountCents)
                      : "—"}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {coupon.usedCount} / {coupon.maxTotalUses ?? "∞"}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {coupon.maxUsesPerUser ?? "—"}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {formatDateTime(coupon.validFrom)} → {formatDateTime(coupon.validUntil)}
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <span
                      className={
                        coupon.active
                          ? "rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-400"
                          : "rounded-full bg-red-100 px-3 py-1 text-xs font-medium text-red-700 dark:bg-red-900/40 dark:text-red-400"
                      }
                    >
                      {coupon.active ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => startEdit(coupon)}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(coupon)}
                        disabled={togglingId === coupon.id}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        {coupon.active ? "Desactivar" : "Activar"}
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
