import {
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
} from 'class-validator';

import { ServiceType } from '@prisma/client';

export class NearbyCaretakersDto {
  @IsEnum(ServiceType)
  serviceType: ServiceType;

  @IsLatitude()
  latitude: number;

  @IsLongitude()
  longitude: number;

  @IsOptional()
  @IsString()
  careRecipientId?: string;
}