import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';

import { ActivitiesModule } from '../activities/activities.module';
import { CommunicationsModule } from '../communications/communications.module';

import { ContractController } from './contract.controller';
import { ContractOperationsController } from './contract-operations.controller';
import { ContractLifecycleController } from './contract-lifecycle.controller';

import { ContractService } from './contract.service';
import { ContractOperationsService } from './contract-operations.service';
import { ContractAutomationService } from './contract-automation.service';
import { ContractAmendmentService } from './contract-amendment.service';
import { ContractCompensationService } from './contract-compensation.service';

import { ContractAutomationProcessor } from './contract-automation.processor';
import { ContractAutomationQueueService } from './contract-automation.queue.service';


import {
  CONTRACT_AUTOMATION_QUEUE,
} from './contract-automation.constants';

@Module({
  imports: [
  ActivitiesModule,
  CommunicationsModule,
  BullModule.registerQueue({
    name: CONTRACT_AUTOMATION_QUEUE,
  }),
],

  controllers: [
    /*
     * Client contract CRUD and staff review.
     */
    ContractController,

    /*
     * ContractSession operational actions:
     * cancellation, time changes and relief.
     */
    ContractOperationsController,

    /*
     * Contract amendment and compensation lifecycle.
     */
    ContractLifecycleController,
  ],

  providers: [
    /*
     * Core contract authority.
     */
    ContractService,

    /*
     * Per-occurrence ContractSession authority.
     */
    ContractOperationsService,

    /*
     * Contract lifecycle.
     */
    ContractAmendmentService,
    ContractCompensationService,

    /*
     * Rolling session generation and
     * ContractSession -> Booking automation.
     */
    ContractAutomationService,
    ContractAutomationQueueService,
    ContractAutomationProcessor,
  ],

  exports: [
    ContractService,
    ContractOperationsService,
    ContractAutomationService,
    ContractAmendmentService,
    ContractCompensationService,
  ],
})
export class ContractModule {}