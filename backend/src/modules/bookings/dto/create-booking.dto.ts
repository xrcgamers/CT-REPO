// CARETAKE_HOME_CARE_QUANTITY_ISINT_FIX_V1
// CARETAKE_HOME_CARE_QUANTITY_V1
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
  IsInt,
} from 'class-validator';

import {
  BookingMode,
  ServiceType,
} from '@prisma/client';

export class BookingActivitySelectionDto {
  @IsString()
  code: string;

  @IsInt()
  @Min(1)
  @Max(100)
  quantity: number;
}

export class CreateBookingDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsEnum(BookingMode)
  bookingMode: BookingMode;

  @IsOptional()
  @IsString()
  careRecipientId?: string;

  /**
   * Optional Client preference only.
   * Matching must still re-check full eligibility and may fall back
   * to another Caretaker if this Caretaker is unavailable.
   */
  @IsOptional()
  @IsString()
  preferredCaretakerId?: string;

  @IsString()
  serviceLocationId: string;

  @IsOptional()
  @IsDateString()
  requestedStartAt?: string;

  @IsNumber(
    {
      allowInfinity: false,
      allowNaN: false,
      maxDecimalPlaces: 2,
    },
  )
  @Min(0.5)
  @Max(9)
  requestedDurationHours: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  activityNames?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => BookingActivitySelectionDto)
  activitySelections?: BookingActivitySelectionDto[];

  @IsOptional()
  @IsObject()
  carePlanSnapshot?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}