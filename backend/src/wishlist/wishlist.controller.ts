import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { WishlistService, WishlistItemView } from './wishlist.service';
import { AddWishlistItemDto } from './dto/add-wishlist-item.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload.interface';

// Wishlist (contracts/api.md §Wishlist) — CRUD simple, autenticado vía
// JwtAuthGuard global (common.module.ts), sin @Roles (cualquier rol guarda
// favoritos). Identificada por productVariantId, no por el id propio del
// WishlistItem — el frontend (card de producto) conoce la variante, no el
// id del registro de wishlist.
@Controller({ path: 'wishlist', version: '1' })
export class WishlistController {
  constructor(private readonly wishlistService: WishlistService) {}

  @Get()
  findAll(@CurrentUser() user: JwtPayload): Promise<WishlistItemView[]> {
    return this.wishlistService.findAllForUser(user.sub);
  }

  @Post()
  addItem(
    @CurrentUser() user: JwtPayload,
    @Body() dto: AddWishlistItemDto,
  ): Promise<WishlistItemView> {
    return this.wishlistService.addItem(user.sub, dto.productVariantId);
  }

  @Delete(':productVariantId')
  async removeItem(
    @CurrentUser() user: JwtPayload,
    @Param('productVariantId', ParseUUIDPipe) productVariantId: string,
  ): Promise<void> {
    await this.wishlistService.removeItem(user.sub, productVariantId);
  }
}
