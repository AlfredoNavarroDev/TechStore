import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { CouponsService } from './coupons.service';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Audited } from '../audit/audited.decorator';

// T089 — CRUD de cupones (ADMIN, US6). Código duplicado → DUPLICATE_RESOURCE
// vía GlobalExceptionFilter + UQ_coupon_code (research.md §15).
@Controller({ path: 'coupons', version: '1' })
@Roles(Role.ADMIN)
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Get()
  findAll() {
    return this.couponsService.findAll();
  }

  @Post()
  @Audited('Coupon')
  create(@Body() dto: CreateCouponDto) {
    return this.couponsService.create(dto);
  }

  @Patch(':id')
  @Audited('Coupon')
  update(@Param('id') id: string, @Body() dto: UpdateCouponDto) {
    return this.couponsService.update(id, dto);
  }
}
