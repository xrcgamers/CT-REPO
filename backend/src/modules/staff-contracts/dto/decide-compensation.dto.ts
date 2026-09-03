import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  CompensationStatus,
} from '@prisma/client';

export class DecideCompensationDto {
  @IsEnum(CompensationStatus)
  status: CompensationStatus;

  @IsOptional()
  @IsInt()
  @Min(0)
  approvedAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}
