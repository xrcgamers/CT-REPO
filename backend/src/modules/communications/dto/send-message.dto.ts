import {
  IsEnum,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  MessageType,
} from '@prisma/client';

export class SendMessageDto {
  @IsEnum(MessageType)
  type: MessageType;

  @IsString()
  @MinLength(1)
  @MaxLength(3000)
  body: string;
}
