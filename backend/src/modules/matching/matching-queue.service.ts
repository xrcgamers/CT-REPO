import {
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import {
  MATCHING_CYCLE_TIMEOUT_JOB,
  MATCHING_DEFERRED_START_JOB,
  MATCHING_OFFER_TIMEOUT_JOB,
  MATCHING_QUEUE,
  MATCHING_RECOVERY_SWEEP_JOB,
} from './matching.constants';

const MATCHING_RECOVERY_SWEEP_EVERY_MS =
  60_000;

@Injectable()
export class MatchingQueueService
  implements OnModuleInit
{
  constructor(
    @InjectQueue(MATCHING_QUEUE)
    private readonly queue: Queue,
  ) {}

  async onModuleInit() {
    /*
     * Recovery sweep:
     * Individual delayed timeout jobs are the primary mechanism.
     * This recurring job is a safety net for bookings that were already
     * MATCHING before this feature existed, or if a delayed job was lost.
     */
    await this.queue.add(
      MATCHING_RECOVERY_SWEEP_JOB,
      {},
      {
        jobId:
          'matching-recovery-sweep',
        repeat: {
          every:
            MATCHING_RECOVERY_SWEEP_EVERY_MS,
        },
        removeOnComplete: 100,
        removeOnFail: 1000,
      },
    );
  }

  async scheduleDeferredMatching(
    bookingId: string,
    requestedStartAt: Date,
    startMatchingAt: Date,
  ) {
    const delay = Math.max(
      startMatchingAt.getTime() - Date.now(),
      0,
    );
    const jobId =
      `deferred-matching-${bookingId}`;

    const existing =
      await this.queue.getJob(jobId);
    if (existing) {
      await existing
        .remove()
        .catch(() => undefined);
    }

    await this.queue.add(
      MATCHING_DEFERRED_START_JOB,
      {
        bookingId,
        requestedStartAt:
          requestedStartAt.toISOString(),
      },
      {
        delay,
        jobId,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );
  }

  async scheduleOfferTimeout(
    attemptId: string,
    bookingId: string,
    expiresAt: Date,
  ) {
    const delay = Math.max(
      expiresAt.getTime() - Date.now(),
      0,
    );

    await this.queue.add(
      MATCHING_OFFER_TIMEOUT_JOB,
      {
        attemptId,
        bookingId,
      },
      {
        delay,
        jobId:
          `assignment-attempt-${attemptId}`,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );
  }

  async scheduleMatchingCycleTimeout(
    bookingId: string,
    cycleNumber: number,
    expiresAt: Date,
  ) {
    const delay = Math.max(
      expiresAt.getTime() - Date.now(),
      0,
    );

    await this.queue.add(
      MATCHING_CYCLE_TIMEOUT_JOB,
      {
        bookingId,
        cycleNumber,
      },
      {
        delay,
        /*
         * Cycle number is part of the job id so a stale timeout from
         * cycle 1 can never replace or cancel the timeout for cycle 2.
         */
        jobId:
          `matching-cycle-${bookingId}-${cycleNumber}`,
        attempts: 5,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );
  }
}
