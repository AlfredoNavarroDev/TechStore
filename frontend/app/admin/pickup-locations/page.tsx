"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getPickupLocations,
  createPickupLocation,
  updatePickupLocation,
  type PickupLocation,
} from "@/lib/api-client";

// T075 — panel admin: gestión de sucursales/pickup locations (US4).
// Mismo patrón de auth client-side que admin/audit-log/page.tsx. Shape
// { id, name, address, active } confirmado contra
// backend/src/pickup-locations/pickup-locations.controller.ts +
// entities/pickup-location.entity.ts. No hay DELETE (comentario T070 en el
// controller): desactivar/reactivar es PATCH { active }.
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
    if (!isAdmin) {
      setIsLoading(false);
      return;
    }
    loadLocations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setAddress("");
    setFormError(null);
  }

  function startEdit(location: PickupLocation) {
    setEditingId(location.id);
    setName(location.name);
    setAddress(location.address);
    setFormError(null);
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
      resetForm();
      loadLocations();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar la sucursal.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleToggleActive(location: PickupLocation) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    setError(null);
    setTogglingId(location.id);
    try {
      await updatePickupLocation(session.accessToken, location.id, {
        active: !location.active,
      });
      loadLocations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la sucursal.");
    } finally {
      setTogglingId(null);
    }
  }

  if (sessionStatus === "loading") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Cargando...</p>
      </div>
    );
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Sucursales</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para administrar sucursales.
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
      <div className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Sucursales</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para administradores.
        </p>
      </div>
    );
  }

  const list = locations ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Sucursales</h1>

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
            htmlFor="address"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Dirección
          </label>
          <input
            id="address"
            type="text"
            required
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="mt-1 w-64 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          {editingId ? "Guardar cambios" : "Crear sucursal"}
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
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando sucursales...</p>
      )}

      {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <p data-testid="pickup-locations-empty" className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
          No hay sucursales registradas.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2 pr-4">Nombre</th>
                <th className="py-2 pr-4">Dirección</th>
                <th className="py-2 pr-4">Estado</th>
                <th className="py-2 pr-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((location) => (
                <tr key={location.id} data-testid="pickup-location-row">
                  <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                    {location.name}
                  </td>
                  <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                    {location.address}
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <span
                      className={
                        location.active
                          ? "rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700 dark:bg-green-900/40 dark:text-green-400"
                          : "rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                      }
                    >
                      {location.active ? "Activa" : "Inactiva"}
                    </span>
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => startEdit(location)}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(location)}
                        disabled={togglingId === location.id}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        {location.active ? "Desactivar" : "Activar"}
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
