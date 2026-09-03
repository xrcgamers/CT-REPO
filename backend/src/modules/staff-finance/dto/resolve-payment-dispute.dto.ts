import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  PhysicalPaymentStatus,
} from '@prisma/client';

export class ResolvePaymentDisputeDto {
  @IsEnum(PhysicalPaymentStatus)
  status: PhysicalPaymentStatus;

  @IsOptional()
  @IsInt()
  @Min(0)
  confirmedReceivedAmount?: number;

  @IsString()
  @MaxLength(2000)
  reason: string;
}
