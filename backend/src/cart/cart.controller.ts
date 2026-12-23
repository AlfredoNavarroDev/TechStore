import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CartService, CartActor, CartView } from './cart.service';
import { AddCartItemDto } from './dto/add-cart-item.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { MergeCartDto } from './dto/merge-cart.dto';
import { Public } from '../common/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/types/jwt-payload.interface';
import { LimitQueryDto } from '../recommendations/recommendations.controller';
import { Product } from '../products/entities/product.entity';

const GUEST_CART_HEADER = 'x-guest-cart-id';

// T052 — carrito (FR-005..007, FR-020, FR-024): invitado (Redis, header
// X-Guest-Cart-Id) o autenticado (Postgres). @Public() + OptionalJwtAuthGuard
// deja pasar sin token, pero igual resuelve request.user si viene uno válido.
@Controller({ path: 'cart', version: '1' })
@Public()
@UseGuards(OptionalJwtAuthGuard)
export class CartController {
  constructor(private readonly cartService: CartService) {}

  @Get()
  getCart(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
  ): Promise<CartView> {
    return this.cartService.getCart(this.toActor(user, guestCartId));
  }

  @Get('suggestions')
  getSuggestions(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Query() query: LimitQueryDto,
  ): Promise<Product[]> {
    return this.cartService.getSuggestions(
      this.toActor(user, guestCartId),
      query.limit ?? 8,
    );
  }

  @Post('items')
  addItem(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Body() dto: AddCartItemDto,
  ): Promise<CartView> {
    return this.cartService.addItem(
      this.toActor(user, guestCartId),
      dto.productVariantId,
      dto.quantity,
    );
  }

  @Patch('items/:id')
  updateItem(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Param('id') id: string,
    @Body() dto: UpdateCartItemDto,
  ): Promise<CartView> {
    return this.cartService.updateItem(
      this.toActor(user, guestCartId),
      id,
      dto.quantity,
    );
  }

  @Delete('items/:id')
  removeItem(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Param('id') id: string,
  ): Promise<CartView> {
    return this.cartService.removeItem(this.toActor(user, guestCartId), id);
  }

  // T053 — fusiona el carrito de invitado al iniciar sesión (FR-007). Requiere
  // autenticación real, a diferencia del resto de /cart.
  @Post('merge')
  mergeCart(
    @CurrentUser() user: JwtPayload | undefined,
    @Body() dto: MergeCartDto,
  ): Promise<CartView> {
    if (!user?.sub) {
      throw new UnauthorizedException(
        'Autenticación requerida para fusionar el carrito.',
      );
    }
    return this.cartService.mergeGuestCart(user.sub, dto.guestCartId);
  }

  private toActor(
    user: JwtPayload | undefined,
    guestCartId: string | undefined,
  ): CartActor {
    return user?.sub
      ? { userId: user.sub }
      : { guestCartId: guestCartId || undefined };
  }
}
