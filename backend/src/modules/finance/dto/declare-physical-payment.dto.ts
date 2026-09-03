import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class DeclarePhysicalPaymentDto {
  @IsInt()
  @Min(1)
  declaredAmount: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
