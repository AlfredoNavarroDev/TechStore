import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
} from '@nestjs/common';
import { OrdersService, OrderView } from './orders.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload.interface';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Audited } from '../audit/audited.decorator';
import { AssignOrderDto } from './dto/assign-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';

// T063 — GET /orders (FR-012, FR-018): sin @Roles() a propósito — los 3
// roles (USER/ADMIN/DELIVERY) acceden, solo cambia el alcance de los datos
// (OrdersService.scopeFilter). Requiere autenticación vía JwtAuthGuard
// global (common.module.ts) — no es @Public().
@Controller({ path: 'orders', version: '1' })
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Get()
  findAll(@CurrentUser() user: JwtPayload): Promise<OrderView[]> {
    return this.ordersService.findAllForActor({
      userId: user.sub,
      role: user.role,
    });
  }

  @Get(':id')
  findOne(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderView> {
    return this.ordersService.findOneForActor(id, {
      userId: user.sub,
      role: user.role,
    });
  }

  // T078 — PATCH /orders/:id/assign (ADMIN, FR-022): asigna repartidor.
  @Patch(':id/assign')
  @Roles(Role.ADMIN)
  @Audited('Order')
  assign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AssignOrderDto,
  ): Promise<OrderView> {
    return this.ordersService.assignDelivery(id, dto);
  }

  // T079 — PATCH /orders/:id/status (FR-017, FR-018): ADMIN cualquier
  // transición válida; DELIVERY solo OUT_FOR_DELIVERY→DELIVERED en propios
  // (OrdersService.updateStatus valida esto y lanza OrderAccessDeniedException
  // fuera de ese caso).
  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.DELIVERY)
  @Audited('Order')
  updateStatus(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateOrderStatusDto,
  ): Promise<OrderView> {
    return this.ordersService.updateStatus(id, dto, {
      userId: user.sub,
      role: user.role,
    });
  }
}
