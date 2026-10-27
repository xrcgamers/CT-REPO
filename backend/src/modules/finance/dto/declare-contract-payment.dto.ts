import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class DeclareContractPaymentDto {
  @IsInt()
  @Min(1)
  amount: number;

  /*
   * Optional when one caretaker is owed for the period.
   *
   * Required by the service when multiple caretakers earned
   * money in the same billing week.
   */
  @IsOptional()
  @IsString()
  caretakerId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
