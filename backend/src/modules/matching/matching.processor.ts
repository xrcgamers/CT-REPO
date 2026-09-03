import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';

import { Job } from 'bullmq';

import { MatchingService } from './matching.service';

import {
  MATCHING_OFFER_TIMEOUT_JOB,
  MATCHING_QUEUE,
} from './matching.constants';

interface MatchingOfferTimeoutJob {
  attemptId: string;
  bookingId: string;
}

@Processor(MATCHING_QUEUE)
export class MatchingProcessor
  extends WorkerHost
{
  constructor(
    private readonly matchingService:
      MatchingService,
  ) {
    super();
  }

  async process(
    job: Job<
      MatchingOfferTimeoutJob,
      unknown,
      string
    >,
  ) {
    switch (job.name) {
      case MATCHING_OFFER_TIMEOUT_JOB:
        return this.matchingService
          .handleOfferTimeout(
            job.data.attemptId,
            job.data.bookingId,
          );

      default:
        throw new Error(
          `Unknown matching job: ${job.name}`,
        );
    }
  }
}