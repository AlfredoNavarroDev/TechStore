import { Type } from 'class-transformer';
import { ValidateNested } from 'class-validator';
import { DeliveryAddressDto } from './delivery-address.dto';

export class CheckoutDto {
  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  deliveryAddress: DeliveryAddressDto;
}
