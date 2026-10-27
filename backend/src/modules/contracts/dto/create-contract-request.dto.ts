import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ContractFrequency, DayOfWeek, ServiceType } from '@prisma/client';

export class ContractScheduleDayDto {
  @IsEnum(DayOfWeek)
  dayOfWeek!: DayOfWeek;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  startTime!: string;

  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  endTime!: string;
}

export class CreateContractRequestDto {
  @IsEnum(ServiceType)
  serviceType!: ServiceType;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  recipientName?: string;

  @IsString()
  serviceLocationId!: string;

  @IsEnum(ContractFrequency)
  frequency!: ContractFrequency;

  @IsDateString()
  startDate!: string;

  @IsDateString()
  endDate!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ArrayUnique()
  @IsString({ each: true })
  activityNames!: string[];

  @IsOptional()
  @IsObject()
  carePlanSnapshot?: Record<string, unknown>;

  @IsArray() @ValidateNested({ each: true }) @Type(() => ContractScheduleDayDto)
  scheduleDays!: ContractScheduleDayDto[];

  @IsOptional() @IsBoolean()
  sameCaretakerPreferred?: boolean;

  @IsOptional() @IsString()
  preferredCaretakerId?: string;

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;
}
