import { Controller, Get, VERSION_NEUTRAL, Version } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';

/**
 * GET /health — sin prefijo /api ni versión, usado por Render para health checks
 * (ver docs/DEPLOYMENT.md).
 */
@Controller('health')
export class HealthController {
  @Get()
  @Version(VERSION_NEUTRAL)
  @Public()
  check() {
    return { status: 'ok', timestamp: new Date().toISOString() };
  }
}
