import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, concatMap, from } from 'rxjs';
import { AuditService, RecordAuditInput } from './audit.service';
import { AUDITED_KEY } from './audited.decorator';
import { AuditEntityType, AuditOperation } from './entities/audit-log.entity';
import { AuthenticatedRequest } from '../common/types/jwt-payload.interface';

type AuditableRequest = AuthenticatedRequest & {
  auditMetadata?: Record<string, { from: unknown; to: unknown }>;
};

interface EntityWithId {
  id?: string;
}

const METHOD_TO_OPERATION: Record<string, AuditOperation> = {
  POST: AuditOperation.CREATE,
  PATCH: AuditOperation.UPDATE,
  PUT: AuditOperation.UPDATE,
  DELETE: AuditOperation.DELETE,
};

// Backoff entre reintentos de un write que falló por agotamiento transitorio
// del pool de conexiones (Neon) — un solo reintento inmediato no le daba
// tiempo al pool a liberar conexiones. 3 reintentos espaciados sí.
const RETRY_DELAYS_MS = [200, 600, 1500];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Corre DESPUÉS de que el handler confirma éxito (evita loguear intentos
 * rechazados por validación/permisos, research.md §14). Para UPDATE/DELETE
 * el propio interceptor saca un snapshot "antes" (previo al handler) y uno
 * "después" (tras el handler) de las columnas reales de la entidad vía
 * AuditService.snapshotEntity, y arma el diff from/to automáticamente — así
 * ningún service individual tiene que acordarse de poblar `auditMetadata`
 * a mano (ver nota histórica: ese mecanismo opcional nunca se usó y el
 * audit log quedaba sin diff en producción). `request.auditMetadata` sigue
 * soportado como override explícito si un service ya calculó el diff.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const entityType = this.reflector.get<AuditEntityType | undefined>(
      AUDITED_KEY,
      context.getHandler(),
    );
    if (!entityType) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<AuditableRequest>();
    const operation =
      METHOD_TO_OPERATION[request.method] ?? AuditOperation.UPDATE;
    const routeEntityId = this.resolveRouteEntityId(request);

    // concatMap (no tap): el audit, con sus reintentos, se espera ANTES de
    // devolver la respuesta — si fuera fire-and-forget, un afterAll/shutdown
    // que cierra el pool justo después de responder puede matar el write a
    // mitad de reintento (visto en e2e: el log de "entrada perdida" salía
    // DESPUÉS de que jest ya había reportado los tests en verde).
    return from(this.snapshotBefore(entityType, operation, routeEntityId)).pipe(
      concatMap((before) =>
        next.handle().pipe(
          concatMap((result: unknown) =>
            from(
              (async () => {
                const body = result as EntityWithId | undefined;
                const entityId = body?.id ?? routeEntityId;
                if (entityId && request.user?.sub) {
                  const metadata = await this.resolveMetadata(
                    entityType,
                    operation,
                    entityId,
                    before,
                    request.auditMetadata,
                  );
                  await this.recordWithRetry(
                    {
                      actorUserId: request.user.sub,
                      entityType,
                      entityId,
                      operation,
                      metadata,
                    },
                    entityType,
                    entityId,
                  );
                }
                return result;
              })(),
            ),
          ),
        ),
      ),
    );
  }

  /** :variantId prevalece sobre :id — una variante auditada como ProductVariant
   * referencia su propio id, no el del producto padre (ver products.controller.ts). */
  private resolveRouteEntityId(request: AuditableRequest): string | undefined {
    return (
      (request.params?.variantId as string | undefined) ??
      (request.params?.id as string | undefined)
    );
  }

  private async snapshotBefore(
    entityType: AuditEntityType,
    operation: AuditOperation,
    entityId: string | undefined,
  ): Promise<Record<string, unknown> | null> {
    if (operation === AuditOperation.CREATE || !entityId) return null;
    return this.auditService.snapshotEntity(entityType, entityId);
  }

  private async resolveMetadata(
    entityType: AuditEntityType,
    operation: AuditOperation,
    entityId: string,
    before: Record<string, unknown> | null,
    explicitMetadata:
      Record<string, { from: unknown; to: unknown }> | undefined,
  ): Promise<Record<string, { from: unknown; to: unknown }> | null> {
    if (explicitMetadata) return explicitMetadata;

    if (operation === AuditOperation.UPDATE) {
      const after = await this.auditService.snapshotEntity(
        entityType,
        entityId,
      );
      return this.auditService.diffSnapshots(before, after);
    }

    if (operation === AuditOperation.DELETE) {
      return this.auditService.snapshotAsDeletionDiff(before);
    }

    return null;
  }

  private async recordWithRetry(
    input: RecordAuditInput,
    entityType: AuditEntityType,
    entityId: string,
  ): Promise<void> {
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt += 1) {
      try {
        await this.auditService.record(input);
        return;
      } catch (error) {
        const isLastAttempt = attempt === RETRY_DELAYS_MS.length;
        if (isLastAttempt) {
          this.logger.error(
            `Fallo al registrar audit log tras ${attempt + 1} intentos (${entityType}:${entityId}) — entrada perdida`,
            error instanceof Error ? error.stack : String(error),
          );
          return;
        }
        await sleep(RETRY_DELAYS_MS[attempt]);
      }
    }
  }
}
