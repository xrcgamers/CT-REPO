import {
  IsString,
  Length,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ActivateCaretakerDto {
  @IsString()
  @MaxLength(100)
  activationId: string;

  @IsString()
  @Length(6, 6)
  code: string;

  @IsString()
  @MinLength(10)
  @MaxLength(200)
  password: string;
}