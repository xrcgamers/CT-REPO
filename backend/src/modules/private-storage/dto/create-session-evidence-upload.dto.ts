import {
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
  EvidencePolicy,
  EvidenceType,
} from '@prisma/client';

export class CreateSessionEvidenceUploadDto {
  @IsEnum(EvidenceType)
  type: EvidenceType;

  @IsOptional()
  @IsEnum(EvidencePolicy)
  policy?: EvidencePolicy;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  activityId?: string;

  @IsString()
  @MaxLength(150)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(25 * 1024 * 1024)
  fileSize: number;

  @IsOptional()
  @IsDateString()
  capturedAt?: string;
}
