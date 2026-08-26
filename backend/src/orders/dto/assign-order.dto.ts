import { IsUUID } from 'class-validator';

// T078 — PATCH /orders/:id/assign (ADMIN, FR-022): asigna un repartidor.
export class AssignOrderDto {
  @IsUUID()
  assignedDeliveryUserId: string;
}
