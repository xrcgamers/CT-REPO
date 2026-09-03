import { IsString, Length, MaxLength } from 'class-validator';

export class VerifyStaffMfaDto {
  @IsString()
  @MaxLength(100)
  challengeId: string;

  @IsString()
  @Length(6, 6)
  code: string;
}
