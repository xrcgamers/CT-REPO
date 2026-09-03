import { Injectable } from '@nestjs/common';

import {
  InjectQueue,
} from '@nestjs/bullmq';

import { Queue } from 'bullmq';

import {
  MATCHING_OFFER_TIMEOUT_JOB,
  MATCHING_QUEUE,
} from './matching.constants';

@Injectable()
export class MatchingQueueService {
  constructor(
    @InjectQueue(MATCHING_QUEUE)
    private readonly queue: Queue,
  ) {}

  async scheduleOfferTimeout(
    attemptId: string,
    bookingId: string,
    expiresAt: Date,
  ) {
    const delay = Math.max(
      expiresAt.getTime() -
        Date.now(),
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

        /*
         * Idempotent job identifier.
         * We never need two timeout jobs
         * for the same assignment attempt.
         */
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
}