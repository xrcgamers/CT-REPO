import { IsDateString } from 'class-validator';

export class UpdateScheduledBookingDto {
  @IsDateString()
  requestedStartAt: string;
}
