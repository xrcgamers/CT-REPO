import { IsOptional, IsString, MaxLength } from 'class-validator';
export class ReviewContractDto {
  @IsOptional() @IsString() @MaxLength(1000)
  notes?: string;
}
