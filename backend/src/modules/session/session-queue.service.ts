import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

import {
  SESSION_AUTO_COMPLETE_JOB,
  SESSION_QUEUE,
} from './session.constants';

@Injectable()
export class SessionQueueService {
  constructor(
    @InjectQueue(SESSION_QUEUE)
    private readonly queue: Queue,
  ) {}

  async scheduleAutoCompletion(
    sessionId: string,
    finishRequestedAt: Date,
    delayMinutes: number,
  ) {
    const runAt =
      new Date(
        finishRequestedAt.getTime() +
          delayMinutes * 60 * 1000,
      );

    const delay =
      Math.max(
        0,
        runAt.getTime() -
          Date.now(),
      );

    await this.queue.add(
      SESSION_AUTO_COMPLETE_JOB,
      {
        sessionId,
        finishRequestedAt:
          finishRequestedAt.toISOString(),
      },
      {
        delay,
        jobId:
          `session-auto-complete-${sessionId}-${finishRequestedAt.getTime()}`,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    );

    return {
      runAt,
    };
  }
}
