import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export enum CartStatus {
  ACTIVE = 'ACTIVE',
  CONVERTED = 'CONVERTED',
  ABANDONED = 'ABANDONED',
}

// T043 — carrito autenticado (data-model.md §Cart). El carrito de invitado vive en
// Redis (RedisService), no en esta tabla — ver CartService.
@Entity('cart')
export class Cart {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id', nullable: true })
  @Index('idx_cart_user_active', { unique: true, where: "status = 'ACTIVE'" })
  userId: string | null;

  @Column({
    type: 'enum',
    enum: CartStatus,
    enumName: 'cart_status',
    default: CartStatus.ACTIVE,
  })
  status: CartStatus;
}
