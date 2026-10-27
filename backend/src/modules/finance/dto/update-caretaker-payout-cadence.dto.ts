// CARETAKE_PAYOUT_CADENCE_PHASE_A_V1
import {
  IsEnum,
} from 'class-validator';

import {
  CaretakerPayoutCadence,
} from '@prisma/client';

export class UpdateCaretakerPayoutCadenceDto {
  @IsEnum(
    CaretakerPayoutCadence,
  )
  payoutCadence:
    CaretakerPayoutCadence;
}
