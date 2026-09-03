import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { EducationLevel } from '@prisma/client';

export class RegisterCandidateLanguageDto {
  @IsString()
  @MinLength(2)
  @MaxLength(20)
  languageCode: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  languageName: string;
}

export class RegisterCandidateDto {
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;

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

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => RegisterCandidateLanguageDto)
  languages?: RegisterCandidateLanguageDto[];
}