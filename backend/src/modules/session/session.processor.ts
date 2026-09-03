import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import { Job } from 'bullmq';

import {
  SESSION_AUTO_COMPLETE_JOB,
  SESSION_QUEUE,
} from './session.constants';
import { SessionService } from './session.service';

@Processor(SESSION_QUEUE)
export class SessionProcessor extends WorkerHost {
  constructor(
    private readonly sessionService:
      SessionService,
  ) {
    super();
  }

  async process(job: Job) {
    switch (job.name) {
      case SESSION_AUTO_COMPLETE_JOB:
        return this.sessionService
          .handleAutoCompletion(
            job.data.sessionId,
            job.data.finishRequestedAt,
          );

      default:
        return {
          ignored: true,
          reason:
            'UNKNOWN_SESSION_JOB',
        };
    }
  }
}
