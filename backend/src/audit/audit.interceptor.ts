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
 * rechazados por validación/permisos, research.md §14). Los services pueden
 * opcionalmente setear `request.auditMetadata` con el diff from/to antes de
 * terminar, cuando ya lo tenían que leer de todos modos para el UPDATE.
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

    // concatMap (no tap): el audit, con sus reintentos, se espera ANTES de
    // devolver la respuesta — si fuera fire-and-forget, un afterAll/shutdown
    // que cierra el pool justo después de responder puede matar el write a
    // mitad de reintento (visto en e2e: el log de "entrada perdida" salía
    // DESPUÉS de que jest ya había reportado los tests en verde).
    return next.handle().pipe(
      concatMap((result) =>
        from(
          (async () => {
            const body = result as EntityWithId | undefined;
            const entityId =
              body?.id ?? (request.params?.id as string | undefined);
            if (entityId && request.user?.sub) {
              await this.recordWithRetry(
                {
                  actorUserId: request.user.sub,
                  entityType,
                  entityId,
                  operation,
                  metadata: request.auditMetadata ?? null,
                },
                entityType,
                entityId,
              );
            }
            return result;
          })(),
        ),
      ),
    );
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
