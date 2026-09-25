import {
  Type,
} from 'class-transformer';

import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

class DistanceAllowanceBandDto {
  @IsNumber({
    maxDecimalPlaces: 2,
  })
  @Min(0)
  minDistanceKm: number;

  @IsNumber({
    maxDecimalPlaces: 2,
  })
  @Min(0.01)
  maxDistanceKm: number;

  @IsInt()
  @Min(0)
  clientTransportAmount: number;

  @IsInt()
  @Min(0)
  caretakeTransportSubsidy: number;

  @IsInt()
  @Min(0)
  caretakerTransportAllowance: number;
}

export class DistanceAllowanceRulesDto {
  @IsIn([
    'DISTANCE_ALLOWANCE_V1',
  ])
  model:
    'DISTANCE_ALLOWANCE_V1';

  @IsNumber({
    maxDecimalPlaces: 2,
  })
  @Min(15)
  @Max(15)
  maxMatchingDistanceKm: number;

  @IsInt()
  @Min(60)
  @Max(60)
  caretakerOfferTimeoutSeconds: number;

  @IsInt()
  @Min(300)
  @Max(300)
  clientSearchCycleSeconds: number;

  @IsArray()
  @ValidateNested({
    each: true,
  })
  @Type(
    () =>
      DistanceAllowanceBandDto,
  )
  bands:
    DistanceAllowanceBandDto[];
}

export class FinanceSettlementRulesDto {
  @IsInt()
  @Min(0)
  thresholdAmount: number;

  @IsInt()
  @Min(1)
  @Max(30)
  settlementDeadlineDays: number;

  @IsInt()
  @Min(0)
  @Max(30)
  gracePeriodDays: number;

  @IsBoolean()
  restrictMatchingWhenOverdue: boolean;

  /**
   * Number of calendar days after a contract billing period
   * becomes payable before the client payment is considered due.
   *
   * 0 = due immediately when the weekly bill closes.
   *
   * The billing week itself remains a CareTake business invariant:
   * Monday through Sunday in Africa/Kampala.
   */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  contractClientPaymentDueDays?: number;
}

/*
 * These classes intentionally mirror the JSON stored in
 * PricingPolicy.contractPricingRules.
 *
 * The DTO validates the transport shape at the API boundary;
 * PricingService performs the additional business validation
 * that at least one duration and one frequency remain enabled.
 */
export class ContractDurationRulesDto {
  @IsBoolean()
  ONE_MONTH: boolean;

  @IsBoolean()
  TWO_MONTHS: boolean;

  @IsBoolean()
  THREE_MONTHS: boolean;
}

export class ContractFrequencyRulesDto {
  @IsBoolean()
  THREE_DAYS_WEEK: boolean;

  @IsBoolean()
  FIVE_DAYS_WEEK: boolean;
}

export class ContractPricingRulesDto {
  @IsIn([
    'CONTRACT_PRICING_V1',
  ])
  model:
    'CONTRACT_PRICING_V1';

  @ValidateNested()
  @Type(
    () =>
      ContractDurationRulesDto,
  )
  durations:
    ContractDurationRulesDto;

  @ValidateNested()
  @Type(
    () =>
      ContractFrequencyRulesDto,
  )
  frequencies:
    ContractFrequencyRulesDto;
}

export class CreatePricingPolicyDto {
  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  standardHourlyRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  minimumBookingMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  threeDayWeeklyRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  fiveDayWeeklyRate?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  contractMinimumDailyMinutes?: number;

  @IsOptional()
  @ValidateNested()
  @Type(
    () =>
      ContractPricingRulesDto,
  )
  contractPricingRules?:
    ContractPricingRulesDto;

  @IsOptional()
  @IsInt()
  @Min(1)
  normalPaidDailyMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  freeDailyThresholdMinutes?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  contractOvertimeHourlyRate?: number;

  @IsOptional()
  @IsNumber({
    maxDecimalPlaces: 2,
  })
  @Min(0)
  @Max(100)
  commissionPercent?: number;

  @IsOptional()
  @ValidateNested()
  @Type(
    () =>
      DistanceAllowanceRulesDto,
  )
  transportPricingRules?:
    DistanceAllowanceRulesDto;

  @IsOptional()
  @ValidateNested()
  @Type(
    () =>
      FinanceSettlementRulesDto,
  )
  financeSettlementRules?:
    FinanceSettlementRulesDto;

  @IsOptional()
  @IsISO8601()
  effectiveFrom?: string;

  @IsOptional()
  @IsISO8601()
  effectiveUntil?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}