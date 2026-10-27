import { ServiceType } from '@prisma/client';
import { ArrayMinSize, IsArray, IsBoolean, IsEmail, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class DirectLanguageDto {
  @IsString() @MaxLength(20) languageCode: string;
  @IsString() @MaxLength(100) languageName: string;
}
export class CreateDirectCaretakerDto {
  @IsString() @MaxLength(100) firstName: string;
  @IsString() @MaxLength(100) lastName: string;
  @IsString() @MaxLength(30) phone: string;
  @IsEmail() email: string;
  @IsOptional() @IsString() @MaxLength(500) residentialLocation?: string;
  @IsOptional() @IsString() @MaxLength(150) emergencyContact?: string;
  @IsOptional() @IsString() @MaxLength(30) emergencyPhone?: string;
  @IsOptional() @IsInt() @Min(0) yearsOfExperience?: number;
  @IsOptional() @IsString() @MaxLength(3000) professionalBio?: string;
  @IsArray() @ArrayMinSize(1) @IsEnum(ServiceType,{each:true}) serviceTypes: ServiceType[];
  @IsArray() @ArrayMinSize(1) @ValidateNested({each:true}) @Type(()=>DirectLanguageDto) languages: DirectLanguageDto[];
}
export class UpdateDirectCaretakerDto {
  @IsOptional() @IsString() @MaxLength(100) firstName?: string;
  @IsOptional() @IsString() @MaxLength(100) lastName?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() @MaxLength(500) residentialLocation?: string;
  @IsOptional() @IsString() @MaxLength(150) emergencyContact?: string;
  @IsOptional() @IsString() @MaxLength(30) emergencyPhone?: string;
  @IsOptional() @IsInt() @Min(0) yearsOfExperience?: number;
  @IsOptional() @IsString() @MaxLength(3000) professionalBio?: string;
}
export class ReplaceDirectLanguagesDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({each:true}) @Type(()=>DirectLanguageDto) languages: DirectLanguageDto[];
}
export class SetupApprovalDto {
  @IsBoolean() approved: boolean;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
