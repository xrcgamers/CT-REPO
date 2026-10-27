// CARETAKE_HOME_CARE_QUANTITY_V1
import { Type } from 'class-transformer';
// CARETAKE_PRICING_BACKBONE_V2_1
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested,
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

export class BookingPriceQuoteDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsInt()
  @Min(30)
  @Max(9 * 60)
  durationMinutes: number;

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
  @IsInt()
  @Min(0)
  @Max(10)
  recipientCount?: number;

  @IsOptional()
  @IsEnum(BookingMode)
  bookingMode?: BookingMode;

  @IsOptional()
  @IsDateString()
  requestedStartAt?: string;
}
