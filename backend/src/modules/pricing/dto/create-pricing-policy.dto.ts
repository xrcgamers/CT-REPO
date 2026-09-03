import {
  IsArray,
  IsBoolean,
  IsISO8601,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

class BodaPricingRulesDto {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  minimumFare?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  baseFare?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  perKm?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  perMinute?: number | null;
}

class OwnTransportPricingRulesDto {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  @IsInt()
  @Min(0)
  minimumFare?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  perKm?: number | null;
}

class PublicTaxiFareBandDto {
  @IsNumber({
    maxDecimalPlaces: 2,
  })
  @Min(0.01)
  maxDistanceKm: number;

  @IsInt()
  @Min(0)
  fare: number;
}

class PublicTaxiPricingRulesDto {
  @IsBoolean()
  enabled: boolean;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PublicTaxiFareBandDto)
  fareBands: PublicTaxiFareBandDto[];
}

class TransportPricingRulesDto {
  @ValidateNested()
  @Type(() => BodaPricingRulesDto)
  BODA: BodaPricingRulesDto;

  @ValidateNested()
  @Type(() => OwnTransportPricingRulesDto)
  OWN_TRANSPORT: OwnTransportPricingRulesDto;

  @ValidateNested()
  @Type(() => PublicTaxiPricingRulesDto)
  PUBLIC_TAXI: PublicTaxiPricingRulesDto;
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
  @Type(() => TransportPricingRulesDto)
  transportPricingRules?: TransportPricingRulesDto;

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
