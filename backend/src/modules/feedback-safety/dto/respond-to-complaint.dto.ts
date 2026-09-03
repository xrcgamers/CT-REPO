import {
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RespondToComplaintDto {
  @IsString()
  @MinLength(3)
  @MaxLength(5000)
  response: string;
}
