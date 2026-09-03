import {
  IsDateString,
  IsInt,
  IsMimeType,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class RequestCompanyAgreementUploadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  agreementVersion!: string;

  @IsDateString()
  signedAt!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;

  @IsMimeType()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(15 * 1024 * 1024)
  fileSize!: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
