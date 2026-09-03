import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class RegisterDeviceDto {
  @IsString()
  @MaxLength(200)
  deviceId: string;

  @IsString()
  @MaxLength(50)
  platform: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  pushToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  appVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  osVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  deviceModel?: string;
}
