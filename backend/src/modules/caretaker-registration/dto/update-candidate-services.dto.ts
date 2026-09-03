import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
} from 'class-validator';
import { ServiceType } from '@prisma/client';

export class UpdateCandidateServicesDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @IsEnum(ServiceType, { each: true })
  serviceTypes: ServiceType[];
}
