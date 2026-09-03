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
      job.name !==
      FLUTTERWAVE_VERIFY_JOB
    ) {
      return {
        ignored: true,
        reason:
          'UNKNOWN_FLUTTERWAVE_JOB',
      };
    }

    return this.service.verifyAndSettle(
      job.data.txRef,
      job.data.providerTransactionId,
    );
  }
}
