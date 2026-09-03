import {
  ArrayUnique,
  IsArray,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  Role,
  StaffPermission,
} from '@prisma/client';

export class InviteStaffDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  firstName!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  lastName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  jobTitle?: string;

  @IsEnum(Role)
  role!: Role;

  @IsArray()
  @ArrayUnique()
  @IsEnum(StaffPermission, { each: true })
  permissions!: StaffPermission[];
}