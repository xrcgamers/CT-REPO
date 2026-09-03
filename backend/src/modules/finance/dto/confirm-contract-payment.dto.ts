import {
  IsInt,
  Min,
} from 'class-validator';

export class ConfirmContractPaymentDto {
  @IsInt()
  @Min(1)
  receivedAmount: number;
}
