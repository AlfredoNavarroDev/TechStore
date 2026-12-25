import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { Role } from '../common/enums/role.enum';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { email } });
  }

  findById(id: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  async updatePasswordHash(
    userId: string,
    passwordHash: string,
  ): Promise<void> {
    await this.userRepository.update(userId, { passwordHash });
  }

  create(data: {
    email: string;
    name: string;
    passwordHash: string | null;
    phone?: string | null;
    role?: Role;
  }): Promise<User> {
    const user = this.userRepository.create({
      email: data.email,
      name: data.name,
      passwordHash: data.passwordHash,
      phone: data.phone ?? null,
      role: data.role ?? Role.USER,
    });
    return this.userRepository.save(user);
  }

  findAll(role?: Role): Promise<User[]> {
    return this.userRepository.find({
      where: role ? { role } : {},
      order: { createdAt: 'DESC' },
    });
  }

  async updateProfile(id: string, dto: UpdateProfileDto): Promise<User> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('Usuario no encontrado.');
    }
    Object.assign(user, dto);
    return this.userRepository.save(user);
  }
}
