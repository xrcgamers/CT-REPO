// CARETAKE_PAYOUT_DESTINATION_REJECTION_V1
import {
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RejectPayoutDestinationDto {
  @IsString()
  @MinLength(3)
  @MaxLength(1000)
  reason:
    string;
}
