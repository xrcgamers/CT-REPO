import {
  IsEmail,
  IsOptional,
} from 'class-validator';

export class InitiateContractOvertimePaymentDto {
  @IsOptional()
  @IsEmail()
  paymentEmail?: string;
}
