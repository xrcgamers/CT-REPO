import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class VerifyCompanyAgreementDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
