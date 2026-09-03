import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ComplaintStatus } from '@prisma/client';

export class UpdateComplaintDto {
  @IsOptional()
  @IsEnum(ComplaintStatus)
  status?: ComplaintStatus;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  resolution?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  assignedStaffId?: string;

  @IsString()
  @MaxLength(1000)
  reason: string;
}
