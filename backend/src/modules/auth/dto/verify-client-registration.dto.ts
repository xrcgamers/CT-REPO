import { IsString, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class VerifyClientRegistrationDto {
  @ApiProperty({ description: 'Pending registration identifier.' })
  @IsString()
  registrationId!: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, {
    message: 'Verification code must be exactly 6 digits',
  })
  code!: string;
}
