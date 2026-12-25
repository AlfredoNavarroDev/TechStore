"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  getAuditLog,
  type AuditLogEntry,
  type AuditOperation,
} from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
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

// Task 21 — misma convención de variants que lib/order-status.ts:
// creación -> "default" (sólido, evento positivo); actualización -> "secondary"
// (neutro); eliminación -> "destructive". Cubre los tres valores del enum
// AuditOperation (lib/api-client.ts), no hay más.
const OPERATION_BADGE_VARIANT: Record<AuditOperation, "default" | "secondary" | "destructive"> = {
  CREATE: "default",
  UPDATE: "secondary",
  DELETE: "destructive",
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
    return <Skeleton className="h-9 w-40" />;
  }

  if (sessionStatus !== "authenticated") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">Inicia sesión para ver el audit log.</p>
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

  const list = items ?? [];
  const isEmpty = !isLoading && !error && list.length === 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-6">
      <form onSubmit={handleFilterSubmit} className="flex flex-wrap items-end gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="entityType" className="text-xs text-muted-foreground">
            Tipo de entidad
          </Label>
          <Input
            id="entityType"
            type="text"
            placeholder="Product, Order..."
            value={entityType}
            onChange={(e) => setEntityType(e.target.value)}
            className="w-48"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="entityId" className="text-xs text-muted-foreground">
            ID de entidad
          </Label>
          <Input
            id="entityId"
            type="text"
            placeholder="UUID"
            value={entityId}
            onChange={(e) => setEntityId(e.target.value)}
            className="w-48"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="actorUserId" className="text-xs text-muted-foreground">
            Actor (usuario)
          </Label>
          <Input
            id="actorUserId"
            type="text"
            placeholder="UUID"
            value={actorUserId}
            onChange={(e) => setActorUserId(e.target.value)}
            className="w-48"
          />
        </div>
        <Button type="submit" variant="outline">
          Filtrar
        </Button>
      </form>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {isEmpty && (
        <div
          data-testid="audit-log-empty"
          className="liquid-glass rounded-xl border border-dashed border-border/80 bg-card/45 p-10 text-center text-sm text-muted-foreground"
        >
          No se encontraron registros de auditoría para estos filtros.
        </div>
      )}

      {!error && (isLoading || !isEmpty) && (
        <>
          <div className="liquid-glass overflow-hidden rounded-xl border border-border/80 bg-card/45">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Entidad</TableHead>
                  <TableHead>Acción</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Cuándo</TableHead>
                  <TableHead>Cambios</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading ? <TableSkeletonRows cols={5} /> : null}
                {list.map((entry) => (
                  <TableRow key={entry.id} data-testid="audit-log-row">
                    <TableCell className="align-top">
                      <div className="text-foreground">{entry.entityType}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {entry.entityId.slice(0, 8)}
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <Badge variant={OPERATION_BADGE_VARIANT[entry.operation]}>
                        {OPERATION_LABELS[entry.operation] ?? entry.operation}
                      </Badge>
                    </TableCell>
                    <TableCell className="align-top font-mono text-xs text-muted-foreground">
                      {entry.actorUserId.slice(0, 8)}
                    </TableCell>
                    <TableCell className="align-top font-mono text-xs text-muted-foreground">
                      {formatDateTime(entry.createdAt)}
                    </TableCell>
                    <TableCell className="align-top">
                      {entry.metadata ? (
                        <details>
                          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                            Ver diff
                          </summary>
                          <pre className="mt-2 max-w-md overflow-x-auto rounded-md bg-muted p-2 text-xs text-muted-foreground">
                            {JSON.stringify(entry.metadata, null, 2)}
                          </pre>
                        </details>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {!isLoading && (
            <div className="flex items-center justify-between text-sm">
              <p className="text-muted-foreground">
                Página {page} de {totalPages} · {total} registro{total === 1 ? "" : "s"}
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
    </div>
  );
}
