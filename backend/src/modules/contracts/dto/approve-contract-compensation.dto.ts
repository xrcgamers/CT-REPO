import {
  IsDateString,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';

export class ApproveContractCompensationDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  approvedAmount?: number;

  @IsOptional()
  @IsDateString()
  replacementDate?: string;
}
