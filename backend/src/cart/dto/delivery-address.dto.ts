import { IsLatitude, IsLongitude, IsString, MinLength } from 'class-validator';

export class DeliveryAddressDto {
  @IsString()
  @MinLength(1)
  formattedAddress: string;

  @IsLatitude()
  latitude: number;

  @IsLongitude()
  longitude: number;
}
