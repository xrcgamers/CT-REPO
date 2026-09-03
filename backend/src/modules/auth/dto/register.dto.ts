import {
  Equals,
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export class RegisterDto {
  @ApiProperty({
    example: 'John',
    minLength: 1,
    maxLength: 80,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  firstName: string;

  @ApiProperty({
    example: 'Doe',
    minLength: 1,
    maxLength: 80,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  lastName: string;

  @ApiProperty({
    example: 'john@example.com',
    maxLength: 254,
  })
  @IsEmail()
  @MaxLength(254)
  email: string;

  @ApiPropertyOptional({
    description:
      'Optional during registration. Uganda mobile number in 07XXXXXXXX or +2567XXXXXXXX format.',
    example: '+256700000000',
  })
  @IsOptional()
  @IsString()
  @Matches(
    /^(?:0|\+256)7\d{8}$/,
    {
      message:
        'Phone number must be in 07XXXXXXXX or +2567XXXXXXXX format',
    },
  )
  phone?: string;

  @ApiProperty({
    description:
      'Password must contain between 15 and 128 characters.',
    minLength: 15,
    maxLength: 128,
  })
  @IsString()
  @MinLength(15)
  @MaxLength(128)
  password: string;

  @ApiProperty({
    example: true,
    description:
      'The client must accept the current Terms of Service.',
  })
  @Equals(true, {
    message:
      'You must accept the Terms of Service',
  })
  termsAccepted: boolean;

  @ApiProperty({
    example: true,
    description:
      'The client must acknowledge the current Privacy Policy.',
  })
  @Equals(true, {
    message:
      'You must accept the Privacy Policy',
  })
  privacyAccepted: boolean;
}