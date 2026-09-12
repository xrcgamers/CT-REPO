import {
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class RemoveSessionActivityDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
