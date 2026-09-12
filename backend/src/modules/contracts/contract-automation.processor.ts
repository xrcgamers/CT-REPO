import {
  Logger,
} from '@nestjs/common';

import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';

import {
  Job,
} from 'bullmq';

import {
  CONTRACT_AUTOMATION_JOB,
  CONTRACT_AUTOMATION_QUEUE,
  CONTRACT_PRIMARY_MATCH_JOB,
} from './contract-automation.constants';

import {
  ContractAutomationService,
} from './contract-automation.service';

@Processor(
  CONTRACT_AUTOMATION_QUEUE,
  {
    concurrency: 1,
  },
)
export class ContractAutomationProcessor
  extends WorkerHost
{
  private readonly logger =
    new Logger(
      ContractAutomationProcessor.name,
    );

  constructor(
    private readonly service:
      ContractAutomationService,
  ) {
    super();
  }

  async process(
    job: Job,
  ) {
    /*
     * This worker handles two contract automation jobs:
     *
     * 1. contract-maintenance
     *    Periodic recovery/maintenance processing.
     *
     * 2. contract-primary-match
     *    Immediate primary-caretaker matching for a specific
     *    contract.
     */

    if (
      job.name !==
        CONTRACT_AUTOMATION_JOB &&
      job.name !==
        CONTRACT_PRIMARY_MATCH_JOB
    ) {
      this.logger.warn(
        `Ignoring unknown contract automation job: ${job.name}`,
      );

      return {
        ignored: true,

        reason:
          'UNKNOWN_CONTRACT_AUTOMATION_JOB',
      };
    }

    this.logger.log(
      `Starting contract automation job ${job.id ?? 'unknown'} (${job.name})`,
    );

    const startedAt =
      Date.now();

    try {
      /*
       * Immediate primary-caretaker matching.
       */
      if (
        job.name ===
        CONTRACT_PRIMARY_MATCH_JOB
      ) {
        const contractId =
          typeof job.data?.contractId ===
          'string'
            ? job.data.contractId.trim()
            : '';

        if (!contractId) {
          throw new Error(
            'Contract primary matching job is missing contractId',
          );
        }

        const result =
          await this.service.matchPrimaryCaretaker(
            contractId,
          );

        this.logger.log(
          `Completed primary caretaker matching job ${job.id ?? 'unknown'} for contract ${contractId} in ${
            Date.now() -
            startedAt
          }ms`,
        );

        return result;
      }

      /*
       * Scheduled contract maintenance.
       *
       * Because unknown job names were rejected above, reaching
       * this point means the job is CONTRACT_AUTOMATION_JOB.
       */
      const result =
        await this.service.runMaintenance();

      this.logger.log(
        `Completed contract automation job ${job.id ?? 'unknown'} in ${
          Date.now() -
          startedAt
        }ms`,
      );

      return result;
    } catch (error) {
      this.logger.error(
        `Contract automation job ${job.id ?? 'unknown'} (${job.name}) failed after ${
          Date.now() -
          startedAt
        }ms`,
        error instanceof Error
          ? error.stack
          : String(error),
      );

      /*
       * Re-throw so BullMQ marks the job as failed and applies
       * the attempts/backoff configured for that job.
       */
      throw error;
    }
  }
}