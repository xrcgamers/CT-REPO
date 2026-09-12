import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { UpdateContractRequestDto } from './update-contract-request.dto';
export class RequestContractAmendmentDto extends UpdateContractRequestDto {
  @IsString() @MinLength(3) @MaxLength(1000)
  reason!: string;
}
