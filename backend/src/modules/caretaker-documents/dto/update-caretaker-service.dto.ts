import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateCaretakerServiceDto {
  @IsBoolean()
  active: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
