import {
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CompleteSafetyEvidenceDto {
  @IsString()
  @MaxLength(1000)
  storageKey: string;

  @IsString()
  @MaxLength(255)
  fileName: string;

  @IsString()
  @MaxLength(150)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(25 * 1024 * 1024)
  fileSize: number;
}
