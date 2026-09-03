import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
} from 'class-validator';

import { TransportMode } from '@prisma/client';

export class UpdateCaretakerTransportModesDto {
  @IsArray()
  @ArrayMinSize(1, {
    message: 'Select at least one transport mode',
  })
  @ArrayUnique({
    message: 'Transport modes must not contain duplicates',
  })
  @IsEnum(TransportMode, {
    each: true,
    message:
      'Each transport mode must be BODA, PUBLIC_TAXI, or OWN_TRANSPORT',
  })
  modes!: TransportMode[];
}
