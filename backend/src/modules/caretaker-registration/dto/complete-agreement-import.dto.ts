import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsNotEmpty,
  IsString,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CompleteAgreementImportFileDto {
  @IsString()
  @IsNotEmpty()
  rowId: string;

  @IsString()
  @IsNotEmpty()
  storageKey: string;
}

export class CompleteAgreementImportDto {
  @IsString()
  @IsNotEmpty()
  agreementVersion: string;

  @IsDateString()
  signedAt: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => CompleteAgreementImportFileDto)
  files: CompleteAgreementImportFileDto[];
}