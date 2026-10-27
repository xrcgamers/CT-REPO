// CARETAKE_UGANDA_BANK_PAYOUTS_V1_1
import {
  IsEnum,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateIf,
} from 'class-validator';

import {
  CaretakerPayoutMethodType,
  MobileMoneyProvider,
} from '@prisma/client';

export class UpsertCaretakerPayoutDestinationDto {
  @IsEnum(
    CaretakerPayoutMethodType,
  )
  type:
    CaretakerPayoutMethodType;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.MOBILE_MONEY,
  )
  @IsEnum(
    MobileMoneyProvider,
  )
  mobileMoneyProvider?:
    MobileMoneyProvider;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.MOBILE_MONEY,
  )
  @IsString()
  @Matches(
    /^\+?[0-9]{9,15}$/,
    {
      message:
        'Enter a valid Mobile Money number.',
    },
  )
  mobileMoneyNumber?:
    string;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.MOBILE_MONEY,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  mobileMoneyName?:
    string;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.BANK,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  bankName?:
    string;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.BANK,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  bankCode?:
    string;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.BANK,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  bankBranchCode?:
    string;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.BANK,
  )
  @IsString()
  @MinLength(4)
  @MaxLength(40)
  bankAccountNumber?:
    string;

  @ValidateIf(
    value =>
      value.type ===
      CaretakerPayoutMethodType.BANK,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  bankAccountName?:
    string;
}
