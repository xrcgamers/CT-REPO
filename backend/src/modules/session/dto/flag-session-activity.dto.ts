import {
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  SessionActivityStatus,
} from '@prisma/client';

export class FlagSessionActivityDto {
  @IsEnum(SessionActivityStatus)
  status: SessionActivityStatus;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}
