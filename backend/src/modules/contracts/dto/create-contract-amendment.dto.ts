import {
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  ContractAmendmentType,
} from '@prisma/client';

export class CreateContractAmendmentDto {
  @IsEnum(
    ContractAmendmentType,
  )
  type:
    ContractAmendmentType;

  @IsObject()
  proposedValues:
    Record<string, unknown>;

  @IsOptional()
  @IsDateString()
  effectiveFrom?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
