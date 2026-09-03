import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  LedgerDirection,
  LedgerEntryType,
} from '@prisma/client';

export class LedgerAdjustmentDto {
  @IsEnum(LedgerEntryType)
  entryType: LedgerEntryType;

  @IsEnum(LedgerDirection)
  direction: LedgerDirection;

  @IsInt()
  @Min(1)
  amount: number;

  @IsString()
  @MaxLength(1000)
  description: string;

  @IsOptional()
  @IsString()
  bookingId?: string;

  @IsOptional()
  @IsString()
  sessionId?: string;

  @IsOptional()
  @IsString()
  contractId?: string;

  @IsOptional()
  @IsString()
  physicalPaymentId?: string;

  @IsOptional()
  @IsString()
  commissionObligationId?: string;

  @IsOptional()
  @IsString()
  paymentTransactionId?: string;

  @IsOptional()
  @IsString()
  reversalOfEntryId?: string;
}
