import {
  Equals,
  IsEmail,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class StartClientRegistrationDto {
  @ApiProperty({ example: 'John', maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName!: string;

  @ApiProperty({ example: 'Doe', maxLength: 80 })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName!: string;

  @ApiProperty({ example: 'john@example.com', maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({
    example: '+256700000000',
    description: 'Required Uganda mobile number in 07XXXXXXXX or +2567XXXXXXXX format.',
  })
  @IsString()
  @Matches(/^(?:0|\+256)7\d{8}$/, {
    message: 'Phone number must be in 07XXXXXXXX or +2567XXXXXXXX format',
  })
  phone!: string;

  @ApiProperty({ minLength: 15, maxLength: 128 })
  @IsString()
  @MinLength(15)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: true })
  @Equals(true, { message: 'You must accept the Terms of Service' })
  termsAccepted!: boolean;

  @ApiProperty({ example: true })
  @Equals(true, { message: 'You must accept the Privacy Policy' })
  privacyAccepted!: boolean;
}
