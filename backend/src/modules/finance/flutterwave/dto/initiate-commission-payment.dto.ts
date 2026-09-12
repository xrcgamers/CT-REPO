import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsOptional,
  IsEmail,
  IsString,
} from 'class-validator';

export class InitiateCommissionPaymentDto {
  @IsOptional()
  @IsEmail()
  paymentEmail?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(100)
  @IsString({ each: true })
  obligationIds?: string[];
}
