import {
  ArrayUnique,
  IsArray,
  IsEnum,
} from 'class-validator';
import { StaffPermission } from '@prisma/client';

export class UpdateStaffPermissionsDto {
  @IsArray()
  @ArrayUnique()
  @IsEnum(StaffPermission, { each: true })
  permissions!: StaffPermission[];
}