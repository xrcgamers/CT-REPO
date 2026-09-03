import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  ContractCompensationType,
  ContractFailureReason,
} from '@prisma/client';

export class RequestContractCompensationDto {
  @IsString()
  contractSessionId: string;

  @IsEnum(
    ContractFailureReason,
  )
  failureReason:
    ContractFailureReason;

  @IsEnum(
    ContractCompensationType,
  )
  type:
    ContractCompensationType;

  @IsOptional()
  @IsInt()
  @Min(1)
  requestedAmount?: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
