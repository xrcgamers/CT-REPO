import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class RequestSessionFinishDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
