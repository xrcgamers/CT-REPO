import {
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class AssignReliefDto {
  @IsString()
  caretakerId: string;

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason: string;
}
