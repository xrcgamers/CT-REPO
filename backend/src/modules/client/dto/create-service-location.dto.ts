import {
  IsBoolean,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateServiceLocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(80)
  label?: string;

  @IsString()
  @MaxLength(500)
  addressText: string;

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

  @IsLatitude()
  latitude: number;

  @IsLongitude()
  longitude: number;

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

  /**
   * Explicit client acknowledgement that a similar saved place
   * should still be stored as a separate place (for example two
   * apartments in the same building).
   */
  @IsOptional()
  @IsBoolean()
  allowDuplicate?: boolean;
}
