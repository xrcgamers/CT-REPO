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
} from './contract-automation.constants';
import {
  ContractAutomationService,
} from './contract-automation.service';

@Processor(
  CONTRACT_AUTOMATION_QUEUE,
)
export class ContractAutomationProcessor
  extends WorkerHost
{
  constructor(
    private readonly service:
      ContractAutomationService,
  ) {
    super();
  }

  async process(
    job: Job,
  ) {
    if (
      job.name !==
      CONTRACT_AUTOMATION_JOB
    ) {
      return {
        ignored: true,
        reason:
          'UNKNOWN_CONTRACT_AUTOMATION_JOB',
      };
    }

    return this.service.runMaintenance();
  }
}
