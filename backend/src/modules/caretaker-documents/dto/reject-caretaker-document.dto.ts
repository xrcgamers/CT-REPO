import {
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RejectCaretakerDocumentDto {
  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  reason: string;
}
