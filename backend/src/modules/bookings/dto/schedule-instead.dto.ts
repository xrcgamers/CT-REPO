import {
  IsDateString,
} from 'class-validator';

export class ScheduleInsteadDto {
  @IsDateString()
  requestedStartAt: string;
}
