import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class VerifyPayoutDestinationDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
