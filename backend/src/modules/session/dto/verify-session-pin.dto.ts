import {
  IsString,
  Length,
  Matches,
} from 'class-validator';

export class VerifySessionPinDto {
  @IsString()
  @Length(4, 4)
  @Matches(/^\d{4}$/)
  pin: string;
}
