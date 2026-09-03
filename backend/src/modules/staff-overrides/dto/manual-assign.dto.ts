import {
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ManualAssignDto {
  @IsString()
  caretakerId: string;

  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason: string;
}
