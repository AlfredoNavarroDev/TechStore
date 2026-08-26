import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Coupon, CouponDiscountType } from './entities/coupon.entity';
import { CouponRedemption } from './entities/coupon-redemption.entity';
import { CouponInvalidException } from '../common/exceptions/domain-exceptions';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { UpdateCouponDto } from './dto/update-coupon.dto';

export interface CouponPreview {
  code: string;
  discountCents: number;
}

// T088/T089 — validación de cupón contra un carrito (previsualización, sin
// reservar uso — la redención real la hace trg_order_redeem_coupon al
// confirmarse el pago, T090) + CRUD ADMIN (data-model.md §Coupon, FR-027/029).
@Injectable()
export class CouponsService {
  constructor(
    @InjectRepository(Coupon)
    private readonly couponRepository: Repository<Coupon>,
    @InjectRepository(CouponRedemption)
    private readonly redemptionRepository: Repository<CouponRedemption>,
  ) {}

  /**
   * Busca por código case-insensitive (mismo criterio que el índice funcional
   * UQ_coupon_code de la migración Coupons) y valida vigencia/límites contra
   * el subtotal actual del carrito. Lanza CouponInvalidException(reason) o
   * NotFoundException si el código no existe.
   */
  async previewForCart(
    code: string,
    userId: string,
    subtotalCents: number,
  ): Promise<CouponPreview> {
    const coupon = await this.findByCode(code);
    if (!coupon) {
      throw new NotFoundException('Cupón no encontrado.');
    }
    await this.assertRedeemable(coupon, userId);
    if (
      coupon.minOrderAmountCents != null &&
      subtotalCents < coupon.minOrderAmountCents
    ) {
      throw new CouponInvalidException('MIN_AMOUNT_NOT_MET');
    }
    return {
      code: coupon.code,
      discountCents: this.computeDiscount(coupon, subtotalCents),
    };
  }

  private async findByCode(code: string): Promise<Coupon | null> {
    return this.couponRepository
      .createQueryBuilder('coupon')
      .where('UPPER(coupon.code) = UPPER(:code)', { code })
      .getOne();
  }

  private async assertRedeemable(
    coupon: Coupon,
    userId: string,
  ): Promise<void> {
    if (!coupon.active) {
      throw new CouponInvalidException('INACTIVE');
    }
    const now = new Date();
    if (now < coupon.validFrom || now > coupon.validUntil) {
      throw new CouponInvalidException('EXPIRED');
    }
    if (
      coupon.maxTotalUses != null &&
      coupon.usedCount >= coupon.maxTotalUses
    ) {
      throw new CouponInvalidException('LIMIT_REACHED');
    }
    if (coupon.maxUsesPerUser != null) {
      const userRedemptions = await this.redemptionRepository.count({
        where: { couponId: coupon.id, userId },
      });
      if (userRedemptions >= coupon.maxUsesPerUser) {
        throw new CouponInvalidException('LIMIT_REACHED');
      }
    }
  }

  private computeDiscount(coupon: Coupon, subtotalCents: number): number {
    const raw =
      coupon.discountType === CouponDiscountType.PERCENTAGE
        ? Math.round((subtotalCents * coupon.discountValue) / 100)
        : coupon.discountValue;
    return Math.min(raw, subtotalCents);
  }

  // ADMIN CRUD (T089).
  findAll(): Promise<Coupon[]> {
    return this.couponRepository.find({ order: { createdAt: 'DESC' } });
  }

  create(dto: CreateCouponDto): Promise<Coupon> {
    const coupon = this.couponRepository.create({
      code: dto.code,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      minOrderAmountCents: dto.minOrderAmountCents ?? null,
      maxTotalUses: dto.maxTotalUses ?? null,
      maxUsesPerUser: dto.maxUsesPerUser ?? null,
      validFrom: new Date(dto.validFrom),
      validUntil: new Date(dto.validUntil),
      active: dto.active ?? true,
    });
    return this.couponRepository.save(coupon);
  }

  async update(id: string, dto: UpdateCouponDto): Promise<Coupon> {
    const coupon = await this.couponRepository.findOne({ where: { id } });
    if (!coupon) {
      throw new NotFoundException('Cupón no encontrado.');
    }
    if (dto.code !== undefined) coupon.code = dto.code;
    if (dto.discountType !== undefined) coupon.discountType = dto.discountType;
    if (dto.discountValue !== undefined)
      coupon.discountValue = dto.discountValue;
    if (dto.minOrderAmountCents !== undefined) {
      coupon.minOrderAmountCents = dto.minOrderAmountCents;
    }
    if (dto.maxTotalUses !== undefined) coupon.maxTotalUses = dto.maxTotalUses;
    if (dto.maxUsesPerUser !== undefined) {
      coupon.maxUsesPerUser = dto.maxUsesPerUser;
    }
    if (dto.validFrom !== undefined) coupon.validFrom = new Date(dto.validFrom);
    if (dto.validUntil !== undefined)
      coupon.validUntil = new Date(dto.validUntil);
    if (dto.active !== undefined) coupon.active = dto.active;
    return this.couponRepository.save(coupon);
  }
}
