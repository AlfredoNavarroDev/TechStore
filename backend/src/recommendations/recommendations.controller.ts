import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { RecommendationsService } from './recommendations.service';
import { RecordViewDto } from './dto/record-view.dto';
import { Public } from '../common/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/types/jwt-payload.interface';
import { Product } from '../products/entities/product.entity';

const GUEST_CART_HEADER = 'x-guest-cart-id';

export class LimitQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

@Controller({ path: 'recommendations', version: '1' })
@Public()
@UseGuards(OptionalJwtAuthGuard)
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  private toActor(
    user: JwtPayload | undefined,
    guestCartId: string | undefined,
  ) {
    return user?.sub
      ? { userId: user.sub }
      : { guestCartId: guestCartId || undefined };
  }

  @Post('view')
  async recordView(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Body() dto: RecordViewDto,
  ): Promise<void> {
    await this.recommendations.recordView(
      this.toActor(user, guestCartId),
      dto.productId,
    );
  }

  @Get('related/:productId')
  getRelated(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: LimitQueryDto,
  ): Promise<Product[]> {
    return this.recommendations.getRelated(productId, query.limit ?? 8);
  }

  @Get('for-you')
  getForYou(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Query() query: LimitQueryDto,
  ): Promise<Product[]> {
    return this.recommendations.getForYou(
      this.toActor(user, guestCartId),
      query.limit ?? 12,
    );
  }

  // "Historial" de Mi Perfil (mockup historial_techstore_*) — productos
  // vistos tal cual (no derivados), misma fuente Redis que getForYou.
  @Get('recent')
  getRecentlyViewed(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Query() query: LimitQueryDto,
  ): Promise<Product[]> {
    return this.recommendations.getRecentlyViewed(
      this.toActor(user, guestCartId),
      query.limit ?? 20,
    );
  }

  @Delete('recent')
  @HttpCode(HttpStatus.NO_CONTENT)
  async clearRecentlyViewed(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
  ): Promise<void> {
    await this.recommendations.clearRecentlyViewed(
      this.toActor(user, guestCartId),
    );
  }
}
