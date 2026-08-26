import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AuthenticatedRequest } from '../types/jwt-payload.interface';

/**
 * Throttling de /checkout por userId, no por IP (research.md §9 — "stock
 * flotante"/hoarding). El endpoint ya exige autenticación (FR-021), así que
 * request.user siempre está seteado acá.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: AuthenticatedRequest): Promise<string> {
    return Promise.resolve(req.user?.sub ?? req.ip ?? 'unknown');
  }
}
