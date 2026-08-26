"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getAuditLog,
  type AuditLogEntry,
  type AuditOperation,
} from "@/lib/api-client";

// T076 — panel admin: vista de audit log (US4, FR-036). Mismo patrón de auth
// client-side que (account)/orders/page.tsx (useSession + fetch en
// useEffect + loading/error/empty states). No existe todavía
// frontend/app/admin/layout.tsx que centralice el check de rol ADMIN, así
// que se hace aquí directamente (sin redirect forzado, solo mensaje).
const OPERATION_LABELS: Record<AuditOperation, string> = {
  CREATE: "Creación",
  UPDATE: "Actualización",
  DELETE: "Eliminación",
};

const PAGE_SIZE = 20; // fijo en backend/src/audit/audit.service.ts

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

export default function AuditLogPage() {
  const { data: session, status: sessionStatus } = useSession();

  const [entityType, setEntityType] = useState("");
  const [entityId, setEntityId] = useState("");
  const [actorUserId, setActorUserId] = useState("");
  const [page, setPage] = useState(1);

  const [items, setItems] = useState<AuditLogEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = sessionStatus === "authenticated" && session?.role === "ADMIN";

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    const timeoutId = setTimeout(() => {
      setIsLoading(true);
      setError(null);
      getAuditLog(session.accessToken, {
        entityType: entityType || undefined,
        entityId: entityId || undefined,
        actorUserId: actorUserId || undefined,
        page,
      })
        .then((data) => {
          if (!cancelled) {
            setItems(data.items);
            setTotal(data.total);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError(err instanceof Error ? err.message : "No se pudo cargar el audit log.");
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [isAdmin, session, entityType, entityId, actorUserId, page]);

  function handleFilterSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPage(1);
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
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Audit log</h1>
        <p className="mt-4 text-sm text-zinc-500 dark:text-zinc-400">
          Inicia sesión para ver el audit log.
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
      <div className="mx-auto w-full max-w-5xl px-6 py-10">
        <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Audit log</h1>
        <p className="mt-4 text-sm text-red-600 dark:text-red-500">
          Acceso denegado: esta vista es solo para administradores.
        </p>
      </div>
    );
  }

  const list = items ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50">Audit log</h1>

      <form
        onSubmit={handleFilterSubmit}
        className="mt-6 flex flex-wrap items-end gap-4"
      >
        <div>
          <label
            htmlFor="entityType"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Tipo de entidad
          </label>
          <input
            id="entityType"
            type="text"
            placeholder="Product, Order..."
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="entityId"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            ID de entidad
          </label>
          <input
            id="entityId"
            type="text"
            placeholder="UUID"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <div>
          <label
            htmlFor="actorUserId"
            className="block text-xs font-medium text-zinc-500 dark:text-zinc-400"
          >
            Actor (usuario)
          </label>
          <input
            id="actorUserId"
            type="text"
            placeholder="UUID"
            value={actorUserId}
            onChange={(e) => setActorUserId(e.target.value)}
            className="mt-1 rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <button
          type="submit"
          className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white dark:bg-zinc-50 dark:text-zinc-900"
        >
          Filtrar
        </button>
      </form>

      {isLoading && (
        <p className="mt-8 text-sm text-zinc-500 dark:text-zinc-400">Cargando registros...</p>
      )}

      {error && <p className="mt-8 text-sm text-red-600 dark:text-red-500">{error}</p>}

      {isEmpty && (
        <div data-testid="audit-log-empty" className="mt-10">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            No se encontraron registros de auditoría para estos filtros.
          </p>
        </div>
      )}

      {!isLoading && !error && !isEmpty && (
        <>
          <div className="mt-8 overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-xs font-medium text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  <th className="py-2 pr-4">Entidad</th>
                  <th className="py-2 pr-4">Acción</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Cuándo</th>
                  <th className="py-2 pr-4">Cambios</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {list.map((entry) => (
                  <tr key={entry.id} data-testid="audit-log-row">
                    <td className="py-3 pr-4 align-top text-zinc-900 dark:text-zinc-50">
                      <div>{entry.entityType}</div>
                      <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        {entry.entityId.slice(0, 8)}
                      </div>
                    </td>
                    <td className="py-3 pr-4 align-top">
                      <span className="rounded-full bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                        {OPERATION_LABELS[entry.operation] ?? entry.operation}
                      </span>
                    </td>
                    <td className="py-3 pr-4 align-top font-mono text-xs text-zinc-600 dark:text-zinc-400">
                      {entry.actorUserId.slice(0, 8)}
                    </td>
                    <td className="py-3 pr-4 align-top text-zinc-600 dark:text-zinc-400">
                      {formatDateTime(entry.createdAt)}
                    </td>
                    <td className="py-3 pr-4 align-top">
                      {entry.metadata ? (
                        <details>
                          <summary className="cursor-pointer text-xs text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-50">
                            Ver diff
                          </summary>
                          <pre className="mt-2 max-w-md overflow-x-auto rounded-md bg-zinc-50 p-2 text-xs text-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                            {JSON.stringify(entry.metadata, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-xs text-zinc-400 dark:text-zinc-600">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-6 flex items-center justify-between text-sm">
            <p className="text-zinc-500 dark:text-zinc-400">
              Página {page} de {totalPages} · {total} registro{total === 1 ? "" : "s"}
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
    </div>
  );
}
