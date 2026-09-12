import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  Type,
} from 'class-transformer';
import {
  ContractDuration,
  ContractFrequency,
  DayOfWeek,
  ServiceType,
} from '@prisma/client';

export class ContractScheduleDayDto {
  @IsEnum(DayOfWeek)
  dayOfWeek: DayOfWeek;

  @IsString()
  @Matches(
    /^([01]\d|2[0-3]):([0-5]\d)$/,
    {
      message:
        'startTime must use HH:mm format',
    },
  )
  startTime: string;
}

export class CreateContractDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsEnum(ContractDuration)
  duration: ContractDuration;

  @IsEnum(ContractFrequency)
  frequency: ContractFrequency;

  @IsDateString()
  startDate: string;

  @IsInt()
  @Min(240)
  dailyDurationMinutes: number;

  @IsString()
  serviceLocationId: string;

  @IsString()
  @MaxLength(200)
  recipientName: string;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  activityNames: string[];

  @IsOptional()
  @IsString()
  primaryCaretakerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  specialInstructions?: string;

  @IsArray()
  @ArrayUnique(
    (
      item:
        ContractScheduleDayDto,
    ) =>
      item.dayOfWeek,
  )
  @ValidateNested({
    each: true,
  })
  @Type(
    () =>
      ContractScheduleDayDto,
  )
  scheduleDays:
    ContractScheduleDayDto[];
}
