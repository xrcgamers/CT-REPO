import { ServiceType } from '@prisma/client';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCandidateOverrideDto {
  @IsEnum(ServiceType)
  serviceType!: ServiceType;

  @IsOptional()
  @IsString()
  requirementCode?: string;

  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  reason!: string;

  @IsOptional()
  @IsDateString()
  expiresAt?: string;
}
