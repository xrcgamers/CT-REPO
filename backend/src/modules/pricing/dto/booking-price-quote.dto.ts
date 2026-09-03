import {
  IsInt,
  Max,
  Min,
} from 'class-validator';

export class BookingPriceQuoteDto {
  @IsInt()
  @Min(60)
  @Max(1440)
  durationMinutes: number;
}
