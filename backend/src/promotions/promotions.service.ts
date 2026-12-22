import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Promotion } from './entities/promotion.entity';
import { CreatePromotionDto } from './dto/create-promotion.dto';
import { UpdatePromotionDto } from './dto/update-promotion.dto';
import { RedisService } from '../cache/redis.service';

// T098 — CRUD de promociones (ADMIN, US7, data-model.md §Promotion). El
// cálculo de precio efectivo en sí vive en v_product_effective_price
// (migración Promotions) + ProductsService.attachEffectivePrice (T097) —
// este service solo gestiona las filas de `promotion`.
@Injectable()
export class PromotionsService {
  constructor(
    @InjectRepository(Promotion)
    private readonly promotionRepository: Repository<Promotion>,
    private readonly redis: RedisService,
  ) {}

  findAll(): Promise<Promotion[]> {
    return this.promotionRepository.find({ order: { createdAt: 'DESC' } });
  }

  async create(dto: CreatePromotionDto): Promise<Promotion> {
    const promotion = this.promotionRepository.create({
      name: dto.name,
      discountType: dto.discountType,
      discountValue: dto.discountValue,
      scopeType: dto.scopeType,
      productId: dto.productId ?? null,
      brand: dto.brand ?? null,
      categoryId: dto.categoryId ?? null,
      validFrom: new Date(dto.validFrom),
      validUntil: new Date(dto.validUntil),
      active: dto.active ?? true,
    });
    const saved = await this.promotionRepository.save(promotion);
    // Cambia el precio efectivo que ProductsService cachea — research.md §13.
    await this.redis.bumpCatalogVersion();
    return saved;
  }

  async update(id: string, dto: UpdatePromotionDto): Promise<Promotion> {
    const promotion = await this.promotionRepository.findOne({ where: { id } });
    if (!promotion) {
      throw new NotFoundException('Promoción no encontrada.');
    }
    if (dto.name !== undefined) promotion.name = dto.name;
    if (dto.discountType !== undefined)
      promotion.discountType = dto.discountType;
    if (dto.discountValue !== undefined) {
      promotion.discountValue = dto.discountValue;
    }
    if (dto.scopeType !== undefined) promotion.scopeType = dto.scopeType;
    if (dto.productId !== undefined) promotion.productId = dto.productId;
    if (dto.brand !== undefined) promotion.brand = dto.brand;
    if (dto.categoryId !== undefined) promotion.categoryId = dto.categoryId;
    if (dto.validFrom !== undefined) {
      promotion.validFrom = new Date(dto.validFrom);
    }
    if (dto.validUntil !== undefined) {
      promotion.validUntil = new Date(dto.validUntil);
    }
    if (dto.active !== undefined) promotion.active = dto.active;
    const saved = await this.promotionRepository.save(promotion);
    await this.redis.bumpCatalogVersion();
    return saved;
  }
}
