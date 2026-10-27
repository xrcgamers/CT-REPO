import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class RequestCaretakerProfilePhotoUploadDto {
  @IsString()
  @MaxLength(100)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(5 * 1024 * 1024)
  fileSize: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}

export class CompleteCaretakerProfilePhotoUploadDto
  extends RequestCaretakerProfilePhotoUploadDto {
  @IsString()
  @MaxLength(1000)
  storageKey: string;
}
