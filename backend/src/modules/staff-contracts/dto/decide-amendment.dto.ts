import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  ContractAmendmentStatus,
} from '@prisma/client';

export class DecideAmendmentDto {
  @IsEnum(ContractAmendmentStatus)
  status: ContractAmendmentStatus;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reason?: string;
}
