import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class RequestUploadDto {
  @IsString()
  @MaxLength(150)
  mimeType: string;

  @IsInt()
  @Min(1)
  @Max(25 * 1024 * 1024)
  fileSize: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  fileName?: string;
}
