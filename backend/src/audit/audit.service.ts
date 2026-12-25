import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import {
  AuditEntityType,
  AuditLog,
  AuditOperation,
} from './entities/audit-log.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Category } from '../categories/entities/category.entity';
import { Coupon } from '../coupons/entities/coupon.entity';
import { Promotion } from '../promotions/entities/promotion.entity';
import { Order } from '../orders/entities/order.entity';

export interface RecordAuditInput {
  actorUserId: string;
  entityType: AuditEntityType;
  entityId: string;
  operation: AuditOperation;
  metadata?: Record<string, { from: unknown; to: unknown }> | null;
}

export interface AuditChange {
  field: string;
  label: string;
  from: unknown;
  to: unknown;
}

export interface AuditLogView {
  id: string;
  actorUserId: string;
  actor: { id: string; name: string; email: string } | null;
  entityType: AuditEntityType;
  entityId: string;
  entityLabel: string;
  operation: AuditOperation;
  metadata: Record<string, { from: unknown; to: unknown }> | null;
  changes: AuditChange[] | null;
  createdAt: Date;
}

// Columnas que nunca aportan a "qué cambió": el id no cambia, y las dos
// timestamps se tocan en cada UPDATE sin ser el motivo del cambio (ruido en
// el diff si no se excluyen).
const DIFF_IGNORED_COLUMNS = new Set(['id', 'createdAt', 'updatedAt']);

// Traducción campo técnico (nombre de columna TypeORM) → etiqueta legible.
// Cubre los 6 AuditEntityType auditados (Product, ProductVariant, Category,
// Coupon, Promotion, Order) — varios nombres se repiten entre
// entidades (active/name/discountValue) así que un único diccionario alcanza.
const FIELD_LABELS: Record<string, string> = {
  name: 'Nombre',
  slug: 'Slug',
  description: 'Descripción',
  brand: 'Marca',
  categoryId: 'Categoría',
  code: 'Código',
  active: 'Activo',
  status: 'Estado',
  discountType: 'Tipo de descuento',
  discountValue: 'Valor del descuento',
  minOrderAmountCents: 'Monto mínimo de compra',
  maxTotalUses: 'Usos máximos totales',
  maxUsesPerUser: 'Usos máximos por usuario',
  usedCount: 'Veces usado',
  validFrom: 'Válido desde',
  validUntil: 'Válido hasta',
  scopeType: 'Alcance',
  productId: 'Producto',
  attributes: 'Atributos',
  priceCents: 'Precio (centavos)',
  stockQuantity: 'Stock',
  address: 'Dirección',
  deliveryFeeCents: 'Costo de envío (centavos)',
  deliveryFormattedAddress: 'Dirección de entrega',
  deliveryLatitude: 'Latitud de entrega',
  deliveryLongitude: 'Longitud de entrega',
  assignedDeliveryUserId: 'Repartidor asignado',
  couponCode: 'Cupón aplicado',
  discountCents: 'Descuento aplicado (centavos)',
  totalCents: 'Total (centavos)',
  currency: 'Moneda',
};

function labelForField(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

@Injectable()
export class AuditService {
  private readonly snapshotRepositoriesByEntityType: Partial<
    Record<AuditEntityType, Repository<{ id: string }>>
  >;

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(ProductVariant)
    private readonly productVariantRepository: Repository<ProductVariant>,
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(Coupon)
    private readonly couponRepository: Repository<Coupon>,
    @InjectRepository(Promotion)
    private readonly promotionRepository: Repository<Promotion>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
  ) {
    this.snapshotRepositoriesByEntityType = {
      Product: this.productRepository,
      ProductVariant: this.productVariantRepository,
      Category: this.categoryRepository,
      Coupon: this.couponRepository,
      Promotion: this.promotionRepository,
      Order: this.orderRepository,
    };
  }

  async record(input: RecordAuditInput): Promise<void> {
    const entry = this.auditLogRepository.create({
      actorUserId: input.actorUserId,
      entityType: input.entityType,
      entityId: input.entityId,
      operation: input.operation,
      metadata: input.metadata ?? null,
    });
    await this.auditLogRepository.save(entry);
  }

  /**
   * Snapshot de solo columnas reales (sin relations) de una fila auditable,
   * usado por AuditInterceptor para armar el diff from/to de un UPDATE sin
   * que cada service tenga que calcularlo a mano (ver audited.decorator.ts).
   */
  async snapshotEntity(
    entityType: AuditEntityType,
    entityId: string,
  ): Promise<Record<string, unknown> | null> {
    const repository = this.snapshotRepositoriesByEntityType[entityType];
    if (!repository || !entityId) return null;
    const row = await repository.findOne({ where: { id: entityId } });
    if (!row) return null;

    const snapshot: Record<string, unknown> = {};
    for (const column of repository.metadata.columns) {
      snapshot[column.propertyName] = (row as Record<string, unknown>)[
        column.propertyName
      ];
    }
    return snapshot;
  }

  /** Diff genérico entre dos snapshots de la misma entidad (mismas columnas). */
  diffSnapshots(
    before: Record<string, unknown> | null,
    after: Record<string, unknown> | null,
  ): Record<string, { from: unknown; to: unknown }> | null {
    if (!before || !after) return null;
    const diff: Record<string, { from: unknown; to: unknown }> = {};
    const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const key of keys) {
      if (DIFF_IGNORED_COLUMNS.has(key)) continue;
      const from = before[key];
      const to = after[key];
      if (!this.valuesEqual(from, to)) {
        diff[key] = { from, to };
      }
    }
    return Object.keys(diff).length > 0 ? diff : null;
  }

  /** Snapshot completo de una fila a punto de borrarse, en forma de diff (valor → null). */
  snapshotAsDeletionDiff(
    before: Record<string, unknown> | null,
  ): Record<string, { from: unknown; to: unknown }> | null {
    if (!before) return null;
    const diff: Record<string, { from: unknown; to: unknown }> = {};
    for (const [key, value] of Object.entries(before)) {
      if (DIFF_IGNORED_COLUMNS.has(key)) continue;
      diff[key] = { from: value, to: null };
    }
    return Object.keys(diff).length > 0 ? diff : null;
  }

  private valuesEqual(a: unknown, b: unknown): boolean {
    if (a instanceof Date || b instanceof Date) {
      const aTime = a ? new Date(a as string | Date).getTime() : null;
      const bTime = b ? new Date(b as string | Date).getTime() : null;
      return aTime === bTime;
    }
    return JSON.stringify(a) === JSON.stringify(b);
  }

  async findAll(filters: {
    entityType?: string;
    entityId?: string;
    actorUserId?: string;
    page?: number;
  }): Promise<{ items: AuditLogView[]; total: number }> {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const limit = 20;
    const [rows, total] = await this.auditLogRepository.findAndCount({
      where: {
        ...(filters.entityType
          ? { entityType: filters.entityType as AuditEntityType }
          : {}),
        ...(filters.entityId ? { entityId: filters.entityId } : {}),
        ...(filters.actorUserId ? { actorUserId: filters.actorUserId } : {}),
      },
      relations: { actorUser: true },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const entityLabels = await this.resolveEntityLabels(rows);

    const items = rows.map((row) => ({
      id: row.id,
      actorUserId: row.actorUserId,
      actor: row.actorUser
        ? {
            id: row.actorUser.id,
            name: row.actorUser.name,
            email: row.actorUser.email,
          }
        : null,
      entityType: row.entityType,
      entityId: row.entityId,
      entityLabel:
        entityLabels.get(`${row.entityType}:${row.entityId}`) ??
        this.fallbackEntityLabel(row.entityType, row.entityId),
      operation: row.operation,
      metadata: row.metadata,
      changes: row.metadata
        ? Object.entries(row.metadata).map(([field, diff]) => ({
            field,
            label: labelForField(field),
            from: diff.from,
            to: diff.to,
          }))
        : null,
      createdAt: row.createdAt,
    }));

    return { items, total };
  }

  /**
   * Resuelve un nombre legible por cada (entityType, entityId) único de la
   * página actual, en una sola query por tipo (no N+1) — el admin no debería
   * tener que copiar un UUID para saber "qué" cambió.
   */
  private async resolveEntityLabels(
    rows: AuditLog[],
  ): Promise<Map<string, string>> {
    const idsByType = new Map<AuditEntityType, Set<string>>();
    for (const row of rows) {
      if (!idsByType.has(row.entityType)) {
        idsByType.set(row.entityType, new Set());
      }
      idsByType.get(row.entityType)!.add(row.entityId);
    }

    const labels = new Map<string, string>();

    for (const [entityType, idSet] of idsByType) {
      const ids = [...idSet];
      switch (entityType) {
        case 'Product': {
          const products = await this.productRepository.find({
            where: { id: In(ids) },
            select: { id: true, name: true },
          });
          for (const p of products) labels.set(`Product:${p.id}`, p.name);
          break;
        }
        case 'ProductVariant': {
          const variants = await this.productVariantRepository.find({
            where: { id: In(ids) },
            relations: { product: true },
          });
          for (const v of variants) {
            const attrs = Object.entries(v.attributes ?? {})
              .map(([key, value]) => `${key}: ${value}`)
              .join(', ');
            labels.set(
              `ProductVariant:${v.id}`,
              attrs
                ? `${v.product?.name ?? 'Producto'} (${attrs})`
                : (v.product?.name ?? 'Variante de producto'),
            );
          }
          break;
        }
        case 'Category': {
          const categories = await this.categoryRepository.find({
            where: { id: In(ids) },
            select: { id: true, name: true },
          });
          for (const c of categories) labels.set(`Category:${c.id}`, c.name);
          break;
        }
        case 'Coupon': {
          const coupons = await this.couponRepository.find({
            where: { id: In(ids) },
            select: { id: true, code: true },
          });
          for (const c of coupons)
            labels.set(`Coupon:${c.id}`, `Cupón ${c.code}`);
          break;
        }
        case 'Promotion': {
          const promotions = await this.promotionRepository.find({
            where: { id: In(ids) },
            select: { id: true, name: true },
          });
          for (const p of promotions) labels.set(`Promotion:${p.id}`, p.name);
          break;
        }
        case 'Order': {
          // Order no tiene un nombre propio — el correlativo corto (igual al
          // usado en el resto del panel admin) es la mejor referencia estable.
          for (const id of ids) {
            labels.set(`Order:${id}`, `Pedido #${id.slice(0, 8)}`);
          }
          break;
        }
      }
    }

    return labels;
  }

  private fallbackEntityLabel(
    entityType: AuditEntityType,
    entityId: string,
  ): string {
    // La fila ya no existe (DELETE antiguo, o referencia huérfana) — se
    // marca explícitamente en vez de mostrar un UUID pelado.
    return `${entityType} eliminado (#${entityId.slice(0, 8)})`;
  }
}
