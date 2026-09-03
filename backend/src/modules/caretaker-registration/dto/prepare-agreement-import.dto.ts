import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class AgreementImportFileDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;

  @IsString()
  @IsNotEmpty()
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(15 * 1024 * 1024)
  fileSize: number;
}

export class PrepareAgreementImportDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  agreementVersion: string;

  @IsDateString()
  signedAt: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => AgreementImportFileDto)
  files: AgreementImportFileDto[];
}