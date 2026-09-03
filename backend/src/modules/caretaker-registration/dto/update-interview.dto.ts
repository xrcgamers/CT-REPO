import {
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateInterviewDto {
  @IsOptional()
  @IsDateString()
  interviewAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  communicationAssessment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  professionalismAssessment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  safetyAssessment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  experienceAssessment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  documentAssessment?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  interviewNotes?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  internalNotes?: string;
}
