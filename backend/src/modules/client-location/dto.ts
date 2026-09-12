import { IsLatitude, IsLongitude, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';

export class AutocompleteLocationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  input!: string;

  @IsString()
  @Length(36, 36)
  sessionToken!: string;

  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @IsOptional()
  @IsLongitude()
  longitude?: number;
}

export class ResolvePlaceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(256)
  placeId!: string;

  @IsString()
  @Length(36, 36)
  sessionToken!: string;
}

export class ReverseGeocodeDto {
  @IsLatitude()
  latitude!: number;

  @IsLongitude()
  longitude!: number;
}
