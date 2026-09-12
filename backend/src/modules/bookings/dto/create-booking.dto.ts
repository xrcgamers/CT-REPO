import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import {
  BookingMode,
  ServiceType,
} from '@prisma/client';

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

  @IsInt()
  @Min(1)
  @Max(9)
  requestedDurationHours: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  activityNames?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}