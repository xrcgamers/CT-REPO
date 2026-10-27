// CARETAKE_FINANCE_MVP1_COMPLETION_V1
import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import {
  Job,
} from 'bullmq';

import {
  FLUTTERWAVE_QUEUE,
  FLUTTERWAVE_VERIFY_JOB,
} from './flutterwave.constants';

const FLUTTERWAVE_TRANSFER_VERIFY_JOB =
  'verify-transfer';
import {
  FlutterwaveService,
} from './flutterwave.service';

@Processor(
  FLUTTERWAVE_QUEUE,
)
export class FlutterwaveProcessor extends WorkerHost {
  constructor(
    private readonly service:
      FlutterwaveService,
  ) {
    super();
  }

  async process(
    job: Job,
  ) {
    if (
      job.name ===
      FLUTTERWAVE_TRANSFER_VERIFY_JOB
    ) {
      return this.service
        .verifyAndSettleTransfer(
          job.data.reference,
          job.data.providerTransferId,
        );
    }

    if (
      job.name ===
      FLUTTERWAVE_VERIFY_JOB
    ) {
      return this.service.verifyAndSettle(
        job.data.txRef,
        job.data.providerTransactionId,
      );
    }

    return {
      ignored:
        true,

      reason:
        'UNKNOWN_FLUTTERWAVE_JOB',
    };
  }
}
