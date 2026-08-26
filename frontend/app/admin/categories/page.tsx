"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  type Category,
} from "@/lib/api-client";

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
    if (!isAdmin) {
      setIsLoading(false);
      return;
    }
    loadCategories();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  function resetForm() {
    setEditingId(null);
    setName("");
    setSlug("");
    setFormError(null);
  }

  function startEdit(category: Category) {
    setEditingId(category.id);
    setName(category.name);
    setSlug(category.slug);
    setFormError(null);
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
      resetForm();
      loadCategories();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo guardar la categoría.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete(id: string) {
    if (!isAdmin || sessionStatus !== "authenticated") return;
    if (!confirm("¿Eliminar esta categoría?")) return;
    setError(null);
    try {
      await deleteCategory(session.accessToken, id);
      if (editingId === id) resetForm();
      loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la categoría.");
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
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Categorías</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para administrar categorías.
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
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Categorías</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para administradores.
        </p>
      </div>
    );
  }

  const list = categories ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;

  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Categorías</h1>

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
            htmlFor="slug"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Slug
          </label>
          <input
            id="slug"
            type="text"
            required
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <button
          type="submit"
          disabled={isSaving}
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          {editingId ? "Guardar cambios" : "Crear categoría"}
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
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando categorías...</p>
      )}

      {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <p data-testid="categories-empty" className="mt-10 text-sm text-zinc-500 dark:text-zinc-400">
          No hay categorías registradas.
        </p>
      )}

      {!isLoading && !error && !isEmpty && (
        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-2 pr-4">Nombre</th>
                <th className="py-2 pr-4">Slug</th>
                <th className="py-2 pr-4">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
              {list.map((category) => (
                <tr key={category.id} data-testid="category-row">
                  <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                    {category.name}
                  </td>
                  <td className="py-3 pr-4 align-top font-mono text-xs text-zinc-600 dark:text-zinc-400">
                    {category.slug}
                  </td>
                  <td className="py-3 pr-4 align-top">
                    <div className="flex gap-3">
                      <button
                        type="button"
                        onClick={() => startEdit(category)}
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(category.id)}
                        className="text-xs font-medium text-red-600 hover:text-red-800 dark:text-red-500 dark:hover:text-red-400"
                      >
                        Eliminar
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
