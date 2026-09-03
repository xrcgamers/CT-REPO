import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  EducationLevel,
  ServiceType,
} from '@prisma/client';

class ApprovedServiceDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}

class CaretakerLanguageDto {
  @IsString()
  @MaxLength(20)
  languageCode: string;

  @IsString()
  @MaxLength(100)
  languageName: string;
}

export class ApproveRegisterCandidateDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => ApprovedServiceDto)
  services: ApprovedServiceDto[];

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CaretakerLanguageDto)
  languages?: CaretakerLanguageDto[];

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nationality?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  emergencyContact?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  emergencyPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nationalIdNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  tinNumber?: string;

  @IsOptional()
  @IsEnum(EducationLevel)
  educationLevel?: EducationLevel;

  @IsOptional()
  @IsBoolean()
  nursingBackground?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(3000)
  professionalBio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  internalNotes?: string;
}
