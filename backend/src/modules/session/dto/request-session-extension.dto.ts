import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class RequestSessionExtensionDto {
  @IsInt()
  @Min(15)
  @Max(480)
  requestedMinutes: number;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
