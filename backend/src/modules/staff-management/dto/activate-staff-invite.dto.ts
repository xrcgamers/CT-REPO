import {
  IsEmail,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ActivateStaffInviteDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(20)
  @MaxLength(200)
  code!: string;

  @IsString()
  @MinLength(15)
  @MaxLength(128)
  password!: string;
}