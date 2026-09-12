import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches } from 'class-validator';

export class VerifyPasswordRecoveryDto {
  @ApiProperty()
  @IsString()
  recoveryId!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Security code must be exactly 6 digits' })
  code!: string;
}
