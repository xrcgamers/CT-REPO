import {
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import {
  InjectQueue,
} from '@nestjs/bullmq';
import {
  Queue,
} from 'bullmq';

import {
  CONTRACT_AUTOMATION_INTERVAL_MS,
  CONTRACT_AUTOMATION_JOB,
  CONTRACT_AUTOMATION_QUEUE,
  CONTRACT_AUTOMATION_SCHEDULER_ID,
} from './contract-automation.constants';

@Injectable()
export class ContractAutomationQueueService
  implements OnModuleInit
{
  constructor(
    @InjectQueue(
      CONTRACT_AUTOMATION_QUEUE,
    )
    private readonly queue:
      Queue,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      CONTRACT_AUTOMATION_SCHEDULER_ID,
      {
        every:
          CONTRACT_AUTOMATION_INTERVAL_MS,
      },
      {
        name:
          CONTRACT_AUTOMATION_JOB,
        data: {},
        opts: {
          attempts: 3,
          backoff: {
            type:
              'exponential',
            delay: 5000,
          },
          removeOnComplete:
            100,
          removeOnFail:
            500,
        },
      },
    );
  }
}
