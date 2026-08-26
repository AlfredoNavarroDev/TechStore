import { Type } from 'class-transformer';
import { IsEnum, IsOptional, IsUUID, ValidateNested } from 'class-validator';
import { FulfillmentType } from '../../orders/entities/order.entity';
import { DeliveryAddressDto } from './delivery-address.dto';

export class CheckoutDto {
  @IsEnum(FulfillmentType)
  fulfillmentType: FulfillmentType;

  @IsOptional()
  @IsUUID()
  pickupLocationId?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  deliveryAddress?: DeliveryAddressDto;
}
