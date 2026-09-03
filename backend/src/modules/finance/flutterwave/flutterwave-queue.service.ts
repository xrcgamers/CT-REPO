import {
  Injectable,
} from '@nestjs/common';
import {
  InjectQueue,
} from '@nestjs/bullmq';
import {
  Queue,
} from 'bullmq';

import {
  FLUTTERWAVE_QUEUE,
  FLUTTERWAVE_VERIFY_JOB,
} from './flutterwave.constants';

@Injectable()
export class FlutterwaveQueueService {
  constructor(
    @InjectQueue(
      FLUTTERWAVE_QUEUE,
    )
    private readonly queue:
      Queue,
  ) {}

  async enqueueVerification(input: {
    txRef: string;
    providerTransactionId: string;
  }) {
    await this.queue.add(
      FLUTTERWAVE_VERIFY_JOB,
      input,
      {
        jobId:
          `flw-verify-${input.txRef}-${input.providerTransactionId}`,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 5000,
        },
        removeOnComplete:
          1000,
        removeOnFail:
          5000,
      },
    );
  }
}
