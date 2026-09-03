import {
  Module,
} from '@nestjs/common';
import {
  BullModule,
} from '@nestjs/bullmq';

import {
  CommunicationsModule,
} from '../communications/communications.module';
import {
  CONTRACT_AUTOMATION_QUEUE,
} from './contract-automation.constants';
import {
  ContractAutomationProcessor,
} from './contract-automation.processor';
import {
  ContractAutomationQueueService,
} from './contract-automation.queue.service';
import {
  ContractAutomationService,
} from './contract-automation.service';
import {
  ContractController,
} from './contract.controller';
import {
  ContractService,
} from './contract.service';
import {
  ContractOperationsController,
} from './contract-operations.controller';
import {
  ContractOperationsService,
} from './contract-operations.service';

@Module({
  imports: [
    CommunicationsModule,
    BullModule.registerQueue({
      name:
        CONTRACT_AUTOMATION_QUEUE,
    }),
  ],
  controllers: [
    ContractController,
    ContractOperationsController,
  ],
  providers: [
    ContractService,
    ContractOperationsService,
    ContractAutomationService,
    ContractAutomationQueueService,
    ContractAutomationProcessor,
  ],
  exports: [
    ContractService,
    ContractOperationsService,
    ContractAutomationService,
  ],
})
export class ContractModule {}
