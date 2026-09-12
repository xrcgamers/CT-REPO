import { IsString, MinLength } from 'class-validator';

export class CancelContractSessionDto {
  @IsString()
  @MinLength(3)
  reason!: string;
}