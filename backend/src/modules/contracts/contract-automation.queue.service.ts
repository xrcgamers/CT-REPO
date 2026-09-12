import {
  Injectable,
  Logger,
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
  CONTRACT_PRIMARY_MATCH_JOB,
} from './contract-automation.constants';

@Injectable()
export class ContractAutomationQueueService
  implements OnModuleInit
{
  private readonly logger =
    new Logger(
      ContractAutomationQueueService.name,
    );

  constructor(
    @InjectQueue(
      CONTRACT_AUTOMATION_QUEUE,
    )
    private readonly queue:
      Queue,
  ) {}

  async onModuleInit() {
    /*
     * Local worker concurrency is also set to 1 in the processor.
     *
     * Global concurrency is important when Caretake runs multiple
     * backend replicas/workers. Without it, two different workers
     * can execute separate scheduled maintenance jobs concurrently.
     */
    await this.queue.setGlobalConcurrency(
      1,
    );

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
          /*
           * Initial attempt + two retries.
           */
          attempts: 3,

          backoff: {
            type:
              'exponential',

            delay:
              5_000,
          },

          /*
           * Keep enough recent history for staff/ops debugging
           * without allowing Redis job history to grow forever.
           */
          removeOnComplete: {
            count: 100,
          },

          removeOnFail: {
            count: 500,
          },
        },
      },
    );

    this.logger.log(
      `Contract automation scheduler ready: ${CONTRACT_AUTOMATION_SCHEDULER_ID}, interval=${CONTRACT_AUTOMATION_INTERVAL_MS}ms`,
    );
  }

  async enqueuePrimaryMatch(
  contractId: string,
) {
  /*
   * Deterministic job ID prevents duplicate immediate jobs for
   * the same contract from piling up in Redis.
   *
   * The matching operation itself is also protected by the
   * conditional primaryCaretakerId update.
   */
  const jobId =
    `contract-primary-match-${contractId}`;

  await this.queue.add(
    CONTRACT_PRIMARY_MATCH_JOB,

    {
      contractId,
    },

    {
      jobId,

      attempts: 3,

      backoff: {
        type:
          'exponential',

        delay:
          5_000,
      },

      removeOnComplete: {
        count: 100,
      },

      removeOnFail: {
        count: 500,
      },
    },
  );

  this.logger.log(
    `Immediate primary caretaker matching queued for contract ${contractId}`,
  );
}

async enqueueMaintenance(
  source:
    string = 'manual',
) {
  /*
   * This is an immediate maintenance run, separate from the
   * recurring BullMQ scheduler.
   *
   * Do not use a permanent deterministic jobId here because
   * maintenance must be allowed to run again after future
   * contract lifecycle events.
   */
  const job =
    await this.queue.add(
      CONTRACT_AUTOMATION_JOB,

      {
        source,
      },

      {
        attempts: 3,

        backoff: {
          type:
            'exponential',

          delay:
            5_000,
        },

        removeOnComplete: {
          count: 100,
        },

        removeOnFail: {
          count: 500,
        },
      },
    );

  this.logger.log(
    `Immediate contract maintenance queued: job=${job.id ?? 'unknown'}, source=${source}`,
  );

  return job;
}
}