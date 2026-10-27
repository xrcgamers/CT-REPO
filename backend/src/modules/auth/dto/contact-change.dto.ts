
import { IsIn, IsString, Length, MaxLength } from 'class-validator';

export class StartContactChangeDto {
  @IsIn(['PHONE', 'EMAIL'])
  channel!: 'PHONE' | 'EMAIL';

  @IsString()
  @MaxLength(255)
  value!: string;
}

export class VerifyContactChangeDto {
  @IsString()
  challengeId!: string;

  @IsString()
  @Length(6, 6)
  code!: string;
}
