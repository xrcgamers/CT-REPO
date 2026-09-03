import {
  IsInt,
  IsMimeType,
  IsNotEmpty,
  IsString,
  Max,
  Min,
} from 'class-validator';

export class CompleteCompanyAgreementUploadDto {
  @IsString()
  @IsNotEmpty()
  storageKey!: string;

  @IsMimeType()
  mimeType!: string;

  @IsInt()
  @Min(1)
  @Max(15 * 1024 * 1024)
  fileSize!: number;
}
