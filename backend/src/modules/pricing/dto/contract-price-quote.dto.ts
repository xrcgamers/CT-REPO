import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsString,
  Matches,
  ValidateNested,
} from 'class-validator';
import {
  Type,
} from 'class-transformer';
import {
  ContractFrequency,
  DayOfWeek,
} from '@prisma/client';

export class ContractPriceQuoteScheduleDayDto {
  @IsEnum(DayOfWeek)
  dayOfWeek!: DayOfWeek;

  @IsString()
  @Matches(
    /^([01]\d|2[0-3]):[0-5]\d$/,
  )
  startTime!: string;

  @IsString()
  @Matches(
    /^([01]\d|2[0-3]):[0-5]\d$/,
  )
  endTime!: string;
}

export class ContractPriceQuoteDto {
  @IsEnum(ContractFrequency)
  frequency!: ContractFrequency;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({
    each: true,
  })
  @Type(
    () =>
      ContractPriceQuoteScheduleDayDto,
  )
  scheduleDays!:
    ContractPriceQuoteScheduleDayDto[];
}