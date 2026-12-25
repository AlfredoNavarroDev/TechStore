import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Patch,
  Query,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { User } from './entities/user.entity';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload.interface';
import { UpdateProfileDto } from './dto/update-profile.dto';

type PublicUser = Omit<User, 'passwordHash'>;

const toPublicUser = (user: User): PublicUser => ({
  id: user.id,
  email: user.email,
  name: user.name,
  phone: user.phone,
  role: user.role,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

@Controller({ path: 'users', version: '1' })
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // Perfil propio del usuario autenticado (cualquier rol).
  @Get('me')
  async me(@CurrentUser() user: JwtPayload): Promise<PublicUser> {
    const found = await this.usersService.findById(user.sub);
    if (!found) {
      throw new NotFoundException('Usuario no encontrado.');
    }
    return toPublicUser(found);
  }

  @Patch('me')
  async updateMe(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ): Promise<PublicUser> {
    const updated = await this.usersService.updateProfile(user.sub, dto);
    return toPublicUser(updated);
  }

  // T071 — ADMIN lista usuarios (ej. para asignar rol DELIVERY a un pedido).
  @Get()
  @Roles(Role.ADMIN)
  async findAll(@Query('role') role?: Role): Promise<PublicUser[]> {
    const users = await this.usersService.findAll(role);
    return users.map(toPublicUser);
  }
}
