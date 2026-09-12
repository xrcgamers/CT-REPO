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
import { BookingMode } from '@prisma/client';

export class UpdateUnconfirmedBookingDto {
  @IsOptional()
  @IsEnum(BookingMode)
  bookingMode?: BookingMode;

  @IsOptional()
  @IsDateString()
  requestedStartAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(9)
  requestedDurationHours?: number;

  @IsOptional()
  @IsString()
  careRecipientId?: string;

  @IsOptional()
  @IsString()
  serviceLocationId?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  activityNames?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
