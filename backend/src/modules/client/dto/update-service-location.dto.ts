import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class UpdateServiceLocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  addressText?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  district?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  country?: string;

  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  providerPlaceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  buildingName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  apartmentNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(220)
  landmark?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  accessInstructions?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  @IsBoolean()
  allowDuplicate?: boolean;
}
