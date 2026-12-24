import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, In, Repository } from 'typeorm';
import { Order, OrderStatus, FulfillmentType } from './entities/order.entity';
import { OrderItem } from './entities/order-item.entity';
import { Role } from '../common/enums/role.enum';
import { OrderAccessDeniedException } from '../common/exceptions/domain-exceptions';
import { UsersService } from '../users/users.service';
import { AssignOrderDto } from './dto/assign-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { EmailService } from '../email/email.service';
import { deliveryStatusEmail } from '../email/templates/delivery-status';
import { ConfigService } from '@nestjs/config';

export interface OrderActor {
  userId: string;
  role: Role;
}

// Forma expuesta al cliente (frontend/lib/api-client.ts §OrderView) — el
// mismo shape en GET /orders (lista) y GET /orders/:id (detalle), así el
// frontend no necesita un segundo fetch al expandir un pedido de la lista.
export interface OrderItemView {
  id: string;
  productVariantId: string;
  productName: string;
  quantity: number;
  unitPriceCents: number;
}

export interface OrderView {
  id: string;
  userId: string;
  customerName: string;
  customerPhone: string | null;
  assignedDeliveryUserId: string | null;
  status: Order['status'];
  fulfillmentType: Order['fulfillmentType'];
  deliveryFormattedAddress: string | null;
  pickupLocationId: string | null;
  pickupLocationName: string | null;
  deliveryFeeCents: number;
  discountCents: number;
  totalCents: number;
  currency: string;
  createdAt: Date;
  items: OrderItemView[];
}

// T063 — GET /orders y GET /orders/:id (FR-012, FR-018): filtrado por rol
// (USER propios, ADMIN todos, DELIVERY solo asignados). Fuera de alcance en
// el detalle → OrderAccessDeniedException (403), nunca un error crudo de
// TypeORM/Postgres (contracts/api.md §Pedidos, data-model.md §Order).
@Injectable()
export class OrdersService {
  // Máquina de estados válida (data-model.md §Order, comentario de
  // order.entity.ts): PREPARING se ramifica según fulfillmentType — la
  // rama incorrecta (ej. DELIVERY→READY_FOR_PICKUP) queda bloqueada en
  // isValidTransition() por chequeo de fulfillmentType, no acá.
  private static readonly ALLOWED_TRANSITIONS: Record<
    OrderStatus,
    OrderStatus[]
  > = {
    [OrderStatus.PENDING_PAYMENT]: [OrderStatus.PAID, OrderStatus.CANCELLED],
    [OrderStatus.PAID]: [OrderStatus.PREPARING],
    [OrderStatus.PREPARING]: [
      OrderStatus.OUT_FOR_DELIVERY,
      OrderStatus.READY_FOR_PICKUP,
    ],
    [OrderStatus.OUT_FOR_DELIVERY]: [OrderStatus.DELIVERED],
    [OrderStatus.READY_FOR_PICKUP]: [OrderStatus.PICKED_UP],
    [OrderStatus.DELIVERED]: [],
    [OrderStatus.PICKED_UP]: [],
    [OrderStatus.CANCELLED]: [],
  };

  constructor(
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  async findAllForActor(actor: OrderActor): Promise<OrderView[]> {
    const orders = await this.orderRepository.find({
      where: this.scopeFilter(actor),
      relations: { pickupLocation: true, user: true },
      order: { createdAt: 'DESC' },
    });
    if (orders.length === 0) return [];

    const items = await this.orderItemRepository.find({
      where: { orderId: In(orders.map((o) => o.id)) },
      relations: { productVariant: { product: true } },
    });
    const itemsByOrderId = new Map<string, OrderItem[]>();
    for (const item of items) {
      const bucket = itemsByOrderId.get(item.orderId) ?? [];
      bucket.push(item);
      itemsByOrderId.set(item.orderId, bucket);
    }

    return orders.map((order) =>
      this.toView(order, itemsByOrderId.get(order.id) ?? []),
    );
  }

  async findOneForActor(id: string, actor: OrderActor): Promise<OrderView> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: { pickupLocation: true, user: true },
    });
    if (!order) {
      throw new NotFoundException('Pedido no encontrado.');
    }
    if (!this.canAccess(order, actor)) {
      throw new OrderAccessDeniedException();
    }

    const items = await this.orderItemRepository.find({
      where: { orderId: order.id },
      relations: { productVariant: { product: true } },
    });
    return this.toView(order, items);
  }

  // T078 — PATCH /orders/:id/assign (ADMIN, FR-022). El controller ya
  // restringe el endpoint a ADMIN vía @Roles; acá solo se valida que el
  // usuario destino exista y tenga rol DELIVERY (GET /users?role=DELIVERY
  // en el frontend es la fuente de candidatos válidos).
  async assignDelivery(id: string, dto: AssignOrderDto): Promise<OrderView> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: { pickupLocation: true, user: true },
    });
    if (!order) {
      throw new NotFoundException('Pedido no encontrado.');
    }

    const deliveryUser = await this.usersService.findById(
      dto.assignedDeliveryUserId,
    );
    if (!deliveryUser || deliveryUser.role !== Role.DELIVERY) {
      throw new BadRequestException(
        'El usuario indicado no existe o no tiene el rol DELIVERY.',
      );
    }

    order.assignedDeliveryUserId = dto.assignedDeliveryUserId;
    await this.orderRepository.save(order);

    const items = await this.orderItemRepository.find({
      where: { orderId: order.id },
      relations: { productVariant: { product: true } },
    });
    return this.toView(order, items);
  }

  /**
   * T079 — PATCH /orders/:id/status (FR-017, FR-018).
   * ADMIN: cualquier transición válida de la máquina de estados.
   * DELIVERY: SOLO OUT_FOR_DELIVERY→DELIVERED, y SOLO en un pedido de tipo
   * DELIVERY que tiene asignado — cualquier otro intento (no asignado, tipo
   * PICKUP, transición distinta) → OrderAccessDeniedException, la misma que
   * usa findOneForActor para no filtrar por qué exactamente fue rechazado.
   */
  async updateStatus(
    id: string,
    dto: UpdateOrderStatusDto,
    actor: OrderActor,
  ): Promise<OrderView> {
    const order = await this.orderRepository.findOne({
      where: { id },
      relations: { pickupLocation: true, user: true },
    });
    if (!order) {
      throw new NotFoundException('Pedido no encontrado.');
    }

    if (actor.role === Role.DELIVERY) {
      const isOwnDeliveryHandoff =
        order.fulfillmentType === FulfillmentType.DELIVERY &&
        order.assignedDeliveryUserId === actor.userId &&
        order.status === OrderStatus.OUT_FOR_DELIVERY &&
        dto.status === OrderStatus.DELIVERED;
      if (!isOwnDeliveryHandoff) {
        throw new OrderAccessDeniedException();
      }
    } else if (actor.role !== Role.ADMIN) {
      throw new OrderAccessDeniedException();
    } else if (!this.isValidTransition(order, dto.status)) {
      throw new BadRequestException(
        `No se puede pasar de ${order.status} a ${dto.status}.`,
      );
    }

    order.status = dto.status;
    await this.orderRepository.save(order);

    if (
      dto.status === OrderStatus.OUT_FOR_DELIVERY ||
      dto.status === OrderStatus.DELIVERED
    ) {
      const customer = order.user;
      if (customer) {
        const frontendUrl = this.config.get<string>('FRONTEND_URL')!;
        // Fire-and-forget: EmailService.send() nunca rechaza, await acá solo
        // agregaría latencia al endpoint sin ningún beneficio de seguridad.
        void this.emailService.send({
          to: customer.email,
          ...deliveryStatusEmail({
            orderId: order.id,
            variant: dto.status,
            trackingUrl: `${frontendUrl}/orders`,
          }),
        });
      }
    }

    const items = await this.orderItemRepository.find({
      where: { orderId: order.id },
      relations: { productVariant: { product: true } },
    });
    return this.toView(order, items);
  }

  private isValidTransition(order: Order, next: OrderStatus): boolean {
    if (!OrdersService.ALLOWED_TRANSITIONS[order.status]?.includes(next)) {
      return false;
    }
    // PREPARING se ramifica por fulfillmentType: un pedido PICKUP no puede
    // pasar a OUT_FOR_DELIVERY, ni uno DELIVERY a READY_FOR_PICKUP.
    if (
      next === OrderStatus.OUT_FOR_DELIVERY &&
      order.fulfillmentType !== FulfillmentType.DELIVERY
    ) {
      return false;
    }
    if (
      next === OrderStatus.READY_FOR_PICKUP &&
      order.fulfillmentType !== FulfillmentType.PICKUP
    ) {
      return false;
    }
    return true;
  }

  private toView(order: Order, items: OrderItem[]): OrderView {
    return {
      id: order.id,
      userId: order.userId,
      // Gap US5: el repartidor solo tenía userId crudo, sin forma de
      // contactar al cliente al entregar — mismo payload para todos los
      // roles (ver scopeFilter/canAccess, filtran filas no campos).
      customerName: order.user?.name ?? '',
      customerPhone: order.user?.phone ?? null,
      assignedDeliveryUserId: order.assignedDeliveryUserId,
      status: order.status,
      fulfillmentType: order.fulfillmentType,
      deliveryFormattedAddress: order.deliveryFormattedAddress,
      pickupLocationId: order.pickupLocationId,
      pickupLocationName: order.pickupLocation?.name ?? null,
      deliveryFeeCents: order.deliveryFeeCents,
      discountCents: order.discountCents,
      totalCents: order.totalCents,
      currency: order.currency,
      createdAt: order.createdAt,
      items: items.map((item) => ({
        id: item.id,
        productVariantId: item.productVariantId,
        productName: item.productVariant?.product?.name ?? '',
        quantity: item.quantity,
        unitPriceCents: item.unitPriceCents,
      })),
    };
  }

  /**
   * USER: solo los propios (FR-012). ADMIN: todos (FR-012). DELIVERY: solo
   * los que tiene asignados (FR-018, `Order.assignedDeliveryUserId`).
   */
  private scopeFilter(actor: OrderActor): FindOptionsWhere<Order> {
    if (actor.role === Role.ADMIN) return {};
    if (actor.role === Role.DELIVERY) {
      return { assignedDeliveryUserId: actor.userId };
    }
    return { userId: actor.userId };
  }

  private canAccess(order: Order, actor: OrderActor): boolean {
    if (actor.role === Role.ADMIN) return true;
    if (actor.role === Role.DELIVERY) {
      return order.assignedDeliveryUserId === actor.userId;
    }
    return order.userId === actor.userId;
  }
}
