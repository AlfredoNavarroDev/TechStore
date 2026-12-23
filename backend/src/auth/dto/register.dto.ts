import { IsEmail, IsNotEmpty, MinLength } from 'class-validator';

export class RegisterDto {
  @IsEmail()
  email: string;

  @MinLength(8, { message: 'La contraseña debe tener al menos 8 caracteres.' })
  password: string;

  @IsNotEmpty()
  name: string;

  // Requerido: el repartidor lo necesita para contactar al cliente al
  // entregar (OrdersService.toView lo expone como customerPhone).
  @IsNotEmpty({ message: 'El teléfono es obligatorio.' })
  phone: string;
}
