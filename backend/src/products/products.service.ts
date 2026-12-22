import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { In, Repository } from 'typeorm';
import { Product } from './entities/product.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { ProductEffectiveStockView } from './entities/product-effective-stock.view';
import { ProductEffectivePriceView } from './entities/product-effective-price.view';
import { FindProductsDto } from './dto/find-products.dto';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { CreateProductVariantDto } from './dto/create-product-variant.dto';
import { UpdateProductVariantDto } from './dto/update-product-variant.dto';
import { RedisService } from '../cache/redis.service';

const PAGE_SIZE = 20;
// Corto a propósito — ver RedisService.getCatalogVersion().
const CATALOG_CACHE_TTL_SECONDS = 20;

export interface PaginatedProducts {
  data: Product[];
  page: number;
  pageSize: number;
  total: number;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(ProductVariant)
    private readonly productVariantRepository: Repository<ProductVariant>,
    @InjectRepository(ProductEffectiveStockView)
    private readonly effectiveStockRepository: Repository<ProductEffectiveStockView>,
    @InjectRepository(ProductEffectivePriceView)
    private readonly effectivePriceRepository: Repository<ProductEffectivePriceView>,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  // Los e2e seedean promociones/variantes escribiendo directo con el
  // repository (saltándose ProductsService/PromotionsService a propósito,
  // para probar v_product_effective_price aislado) — eso nunca llama
  // bumpCatalogVersion(), así que la cache serviría precio/stock viejo
  // durante todo el TTL. Se desactiva en test, no en dev/prod.
  private get cacheEnabled(): boolean {
    return this.config.get<string>('NODE_ENV') !== 'test';
  }

  // T050 — completa variant.effectiveStock desde v_product_effective_stock
  // (research.md §3) para los productos ya cargados.
  private async attachEffectiveStock(products: Product[]): Promise<void> {
    const variantIds = products.flatMap((p) => p.variants.map((v) => v.id));
    if (variantIds.length === 0) return;

    const rows = await this.effectiveStockRepository.find({
      where: { productVariantId: In(variantIds) },
    });
    const byVariantId = new Map(rows.map((row) => [row.productVariantId, row]));

    for (const product of products) {
      for (const variant of product.variants) {
        variant.effectiveStock =
          byVariantId.get(variant.id)?.effectiveStock ?? variant.stockQuantity;
      }
    }
  }

  // T097 — completa variant.effectivePriceCents desde v_product_effective_price
  // (precedencia PRODUCT > BRAND > CATEGORY, research.md §13) para los
  // productos ya cargados.
  private async attachEffectivePrice(products: Product[]): Promise<void> {
    const variantIds = products.flatMap((p) => p.variants.map((v) => v.id));
    if (variantIds.length === 0) return;

    const rows = await this.effectivePriceRepository.find({
      where: { productVariantId: In(variantIds) },
    });
    const byVariantId = new Map(rows.map((row) => [row.productVariantId, row]));

    for (const product of products) {
      for (const variant of product.variants) {
        variant.effectivePriceCents =
          byVariantId.get(variant.id)?.effectivePriceCents ??
          variant.priceCents;
      }
    }
  }

  async findAll(query: FindProductsDto): Promise<PaginatedProducts> {
    const page = query.page && query.page > 0 ? query.page : 1;
    if (!this.cacheEnabled) return this.findAllUncached(query, page);

    const version = await this.redis.getCatalogVersion();
    const cacheKey = `products:v${version}:list:${query.category ?? ''}:${query.q ?? ''}:${page}`;
    return this.redis.getOrSet(cacheKey, CATALOG_CACHE_TTL_SECONDS, () =>
      this.findAllUncached(query, page),
    );
  }

  private async findAllUncached(
    query: FindProductsDto,
    page: number,
  ): Promise<PaginatedProducts> {
    // Paginar solo sobre ids primero — paginar directo con leftJoinAndSelect sobre
    // variants/images multiplicaría filas (uno-a-muchos) y rompería el LIMIT/OFFSET.
    const idsQb = this.productRepository
      .createQueryBuilder('product')
      .leftJoin('product.category', 'category')
      .select('product.id', 'id')
      .orderBy('product.createdAt', 'DESC');

    if (query.category) {
      idsQb.andWhere('category.slug = :category', {
        category: query.category,
      });
    }
    if (query.q) {
      idsQb.andWhere('product.name ILIKE :q', { q: `%${query.q}%` });
    }

    const total = await idsQb.getCount();
    const rows = await idsQb
      .skip((page - 1) * PAGE_SIZE)
      .take(PAGE_SIZE)
      .getRawMany<{ id: string }>();
    const ids = rows.map((row) => row.id);

    if (ids.length === 0) {
      return { data: [], page, pageSize: PAGE_SIZE, total };
    }

    const items = await this.productRepository.find({
      where: { id: In(ids) },
      relations: { category: true, variants: true, images: true },
    });
    items.forEach((item) =>
      item.images.sort((a, b) => a.position - b.position),
    );

    // find() con `id In(...)` no preserva el orden de la lista de ids — reordenar acá.
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const data = ids
      .map((id) => itemsById.get(id))
      .filter((item): item is Product => item !== undefined);

    await this.attachEffectiveStock(data);
    await this.attachEffectivePrice(data);
    return { data, page, pageSize: PAGE_SIZE, total };
  }

  async findById(id: string): Promise<Product | null> {
    if (!this.cacheEnabled) return this.findByIdUncached(id);

    const version = await this.redis.getCatalogVersion();
    return this.redis.getOrSet(
      `products:v${version}:detail:${id}`,
      CATALOG_CACHE_TTL_SECONDS,
      () => this.findByIdUncached(id),
    );
  }

  private async findByIdUncached(id: string): Promise<Product | null> {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: { category: true, variants: true, images: true },
    });
    if (!product) return null;
    product.images.sort((a, b) => a.position - b.position);
    await this.attachEffectiveStock([product]);
    await this.attachEffectivePrice([product]);
    return product;
  }

  async findByIds(ids: string[]): Promise<Product[]> {
    if (ids.length === 0) return [];
    const items = await this.productRepository.find({
      where: { id: In(ids) },
      relations: { category: true, variants: true, images: true },
    });
    items.forEach((item) =>
      item.images.sort((a, b) => a.position - b.position),
    );
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const data = ids
      .map((id) => itemsById.get(id))
      .filter((item): item is Product => item !== undefined);
    await this.attachEffectiveStock(data);
    await this.attachEffectivePrice(data);
    return data;
  }

  // T069 — CRUD de gestión de inventario (ADMIN, INVENTORY_MANAGER).

  async create(dto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create(dto);
    const saved = await this.productRepository.save(product);
    await this.redis.bumpCatalogVersion();
    return (await this.findById(saved.id)) as Product;
  }

  async update(id: string, dto: UpdateProductDto): Promise<Product> {
    const existing = await this.productRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Producto no encontrado');
    }
    await this.productRepository.update(id, dto);
    await this.redis.bumpCatalogVersion();
    return (await this.findById(id)) as Product;
  }

  async remove(id: string): Promise<void> {
    const existing = await this.productRepository.findOne({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Producto no encontrado');
    }
    // ON DELETE CASCADE en product_variant/product_image (migración Catalog) —
    // no hace falta borrarlos a mano acá.
    await this.productRepository.remove(existing);
    await this.redis.bumpCatalogVersion();
  }

  private async findVariantOfProduct(
    productId: string,
    variantId: string,
  ): Promise<ProductVariant> {
    const variant = await this.productVariantRepository.findOne({
      where: { id: variantId, productId },
    });
    if (!variant) {
      throw new NotFoundException('Variante no encontrada');
    }
    return variant;
  }

  async addVariant(
    productId: string,
    dto: CreateProductVariantDto,
  ): Promise<ProductVariant> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException('Producto no encontrado');
    }
    const variant = this.productVariantRepository.create({
      ...dto,
      productId,
    });
    const saved = await this.productVariantRepository.save(variant);
    await this.redis.bumpCatalogVersion();
    return saved;
  }

  async updateVariant(
    productId: string,
    variantId: string,
    dto: UpdateProductVariantDto,
  ): Promise<ProductVariant> {
    await this.findVariantOfProduct(productId, variantId);
    await this.productVariantRepository.update(variantId, dto);
    await this.redis.bumpCatalogVersion();
    return this.findVariantOfProduct(productId, variantId);
  }

  async removeVariant(productId: string, variantId: string): Promise<void> {
    const variant = await this.findVariantOfProduct(productId, variantId);
    await this.productVariantRepository.remove(variant);
    await this.redis.bumpCatalogVersion();
  }
}
