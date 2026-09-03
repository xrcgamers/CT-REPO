import {
  IsString,
  MaxLength,
} from 'class-validator';

export class VerifyTransactionDto {
  @IsString()
  @MaxLength(1000)
  reason: string;
}
