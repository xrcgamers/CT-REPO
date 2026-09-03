import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class ConfirmPhysicalPaymentDto {
  @IsInt()
  @Min(1)
  confirmedReceivedAmount: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
