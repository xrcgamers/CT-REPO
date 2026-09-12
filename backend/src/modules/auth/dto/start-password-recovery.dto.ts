import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class StartPasswordRecoveryDto {
  @ApiProperty({ example: 'john@example.com', description: 'Account email or phone number.' })
  @IsString()
  @MinLength(3)
  @MaxLength(254)
  identifier!: string;
}
