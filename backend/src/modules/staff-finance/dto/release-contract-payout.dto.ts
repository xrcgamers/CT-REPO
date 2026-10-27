import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class ReleaseContractPayoutDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
