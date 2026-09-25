import { CandidateRequirementStatus, ServiceType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class AssessCandidateRequirementDto {
  @IsEnum(CandidateRequirementStatus)
  status!: CandidateRequirementStatus;

  @IsOptional()
  @IsEnum(ServiceType)
  serviceType?: ServiceType;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  reference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
