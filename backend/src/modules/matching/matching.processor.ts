import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';

import { Job } from 'bullmq';

import { MatchingService } from './matching.service';

import {
  MATCHING_CYCLE_TIMEOUT_JOB,
  MATCHING_DEFERRED_START_JOB,
  MATCHING_OFFER_TIMEOUT_JOB,
  MATCHING_QUEUE,
  MATCHING_RECOVERY_SWEEP_JOB,
} from './matching.constants';

interface MatchingJobData {
  attemptId?: string;
  bookingId?: string;
  requestedStartAt?: string;
  cycleNumber?: number;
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
      MatchingJobData,
      unknown,
      string
    >,
  ) {
    switch (job.name) {
      case MATCHING_OFFER_TIMEOUT_JOB:
        if (
          !job.data.attemptId ||
          !job.data.bookingId
        ) {
          throw new Error(
            'Invalid matching offer-timeout job payload',
          );
        }

        return this.matchingService
          .handleOfferTimeout(
            job.data.attemptId,
            job.data.bookingId,
          );

      case MATCHING_DEFERRED_START_JOB:
        if (!job.data.bookingId) {
          throw new Error(
            'Invalid deferred matching job payload',
          );
        }

        return this.matchingService
          .startMatching(
            job.data.bookingId,
          );

      case MATCHING_CYCLE_TIMEOUT_JOB:
        if (
          !job.data.bookingId ||
          !Number.isInteger(
            job.data.cycleNumber,
          )
        ) {
          throw new Error(
            'Invalid matching cycle-timeout job payload',
          );
        }

        return this.matchingService
          .handleMatchingCycleTimeout(
            job.data.bookingId,
            job.data.cycleNumber!,
          );

      case MATCHING_RECOVERY_SWEEP_JOB:
        return this.matchingService
          .processExpiredMatchingCycles();

      default:
        throw new Error(
          `Unknown matching job: ${job.name}`,
        );
    }
  }
}
