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
  TransportPreference,
} from '@prisma/client';

export class CreateBookingDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsEnum(BookingMode)
  bookingMode: BookingMode;

  @IsOptional()
  @IsEnum(TransportPreference)
  transportPreference?: TransportPreference;

  @IsOptional()
  @IsString()
  careRecipientId?: string;

  @IsString()
  serviceLocationId: string;

  @IsOptional()
  @IsDateString()
  requestedStartAt?: string;

  @IsInt()
  @Min(1)
  @Max(24)
  requestedDurationHours: number;

  @IsOptional()
  @IsString()
  preferredCaretakerId?: string;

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