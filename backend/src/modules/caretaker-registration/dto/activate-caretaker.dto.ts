import {
  IsOptional,
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ActivateCaretakerDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  activationId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  publicCode?: string;

  @IsString()
  @Length(6, 6)
  code: string;

  @IsString()
  @MinLength(8)
  @MaxLength(200)
  password: string;
}
