import {
  IsDateString,
} from 'class-validator';

export class RequestContractTimeChangeDto {
  @IsDateString()
  requestedStartAt: string;
}
