import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Category } from './entities/category.entity';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
  ) {}

  findAll(): Promise<Category[]> {
    return this.categoryRepository.find({ order: { name: 'ASC' } });
  }

  findById(id: string): Promise<Category | null> {
    return this.categoryRepository.findOne({ where: { id } });
  }

  create(data: { name: string; slug: string }): Promise<Category> {
    const category = this.categoryRepository.create(data);
    return this.categoryRepository.save(category);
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
    return this.findById(id) as Promise<Category>;
  }

  async remove(id: string): Promise<void> {
    const category = await this.findById(id);
    if (!category) {
      throw new NotFoundException('Categoría no encontrada.');
    }
    await this.categoryRepository.delete(id);
  }
}
