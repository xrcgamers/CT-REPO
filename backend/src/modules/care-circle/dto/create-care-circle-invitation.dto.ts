import {
  IsEmail,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class CreateCareCircleInvitationDto {
  @ValidateIf((dto) => !dto.inviteePhone)
  @IsEmail()
  @MaxLength(320)
  inviteeEmail?: string;

  @ValidateIf((dto) => !dto.inviteeEmail)
  @IsString()
  @MaxLength(32)
  inviteePhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  message?: string;
}
