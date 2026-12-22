import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import { Category } from './entities/category.entity';
import { RedisService } from '../cache/redis.service';

// Mismo contador de versión que ProductsService (RedisService.getCatalogVersion)
// — categorías también son parte del catálogo que se cachea.
const CATALOG_CACHE_TTL_SECONDS = 20;

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  // Mismo motivo que ProductsService.cacheEnabled: e2e siembra categorías
  // directo por repository, sin pasar por bumpCatalogVersion().
  private get cacheEnabled(): boolean {
    return this.config.get<string>('NODE_ENV') !== 'test';
  }

  async findAll(): Promise<Category[]> {
    if (!this.cacheEnabled) {
      return this.categoryRepository.find({ order: { name: 'ASC' } });
    }
    const version = await this.redis.getCatalogVersion();
    return this.redis.getOrSet(
      `categories:v${version}:list`,
      CATALOG_CACHE_TTL_SECONDS,
      () => this.categoryRepository.find({ order: { name: 'ASC' } }),
    );
  }

  findById(id: string): Promise<Category | null> {
    return this.categoryRepository.findOne({ where: { id } });
  }

  async create(data: { name: string; slug: string }): Promise<Category> {
    const category = this.categoryRepository.create(data);
    const saved = await this.categoryRepository.save(category);
    await this.redis.bumpCatalogVersion();
    return saved;
  }

  async update(
    id: string,
    data: Partial<Pick<Category, 'name' | 'slug'>>,
  ): Promise<Category> {
    const category = await this.findById(id);
    if (!category) {
      throw new NotFoundException('Categoría no encontrada.');
    }
    await this.categoryRepository.update(id, data);
    await this.redis.bumpCatalogVersion();
    return this.findById(id) as Promise<Category>;
  }

  async remove(id: string): Promise<void> {
    const category = await this.findById(id);
    if (!category) {
      throw new NotFoundException('Categoría no encontrada.');
    }
    await this.categoryRepository.delete(id);
    await this.redis.bumpCatalogVersion();
  }
}
