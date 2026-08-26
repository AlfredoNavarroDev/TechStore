import { ExecutionContext, Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { JwtPayload } from '../types/jwt-payload.interface';

/**
 * Variante de JwtAuthGuard para endpoints que aceptan tanto invitados como
 * autenticados (carrito, cupón de carrito — contracts/api.md). Si viene un
 * `Authorization: Bearer` válido, `request.user` queda seteado; si no viene o
 * es inválido, deja pasar igual con `request.user` undefined (nunca 401).
 */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }

  handleRequest<TUser = JwtPayload>(_err: unknown, user: TUser): TUser {
    return user;
  }
}
