import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  CommissionStatus,
} from '@prisma/client';

export class UpdateCommissionObligationDto {
  @IsEnum(CommissionStatus)
  status: CommissionStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}
