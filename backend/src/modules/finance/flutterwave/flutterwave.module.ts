// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
import {
  Module,
} from '@nestjs/common';
import {
  BullModule,
} from '@nestjs/bullmq';

import {
  FLUTTERWAVE_QUEUE,
} from './flutterwave.constants';
import {
  FlutterwaveClient,
} from './flutterwave.client';
import {
  FlutterwaveCommissionController,
} from './flutterwave-commission.controller';

import {
  FlutterwaveContractController,
} from './flutterwave-contract.controller';
import {
  FlutterwaveProcessor,
} from './flutterwave.processor';
import {
  FlutterwaveQueueService,
} from './flutterwave-queue.service';
import {
  FlutterwaveService,
} from './flutterwave.service';

import {
  ContractOvertimeSettlementService,
} from '../contract-overtime-settlement.service';

import {
  ContractBillingSettlementService,
} from '../contract-billing-settlement.service';

import {
  ContractSessionPayoutService,
} from '../contract-session-payout.service';
import {
  FlutterwaveWebhookController,
} from './flutterwave-webhook.controller';

import {
  FlutterwaveConfigValidationService,
} from './flutterwave-config-validation.service';

import {
  CommunicationsModule,
} from '../../communications/communications.module';

@Module({
  imports: [
    BullModule.registerQueue({
      name:
        FLUTTERWAVE_QUEUE,
    }),

    CommunicationsModule,
  ],
  controllers: [
    FlutterwaveCommissionController,
    FlutterwaveContractController,
    FlutterwaveWebhookController,
  ],
  providers: [
    FlutterwaveClient,
    FlutterwaveConfigValidationService,
    ContractSessionPayoutService,
    ContractOvertimeSettlementService,
    ContractBillingSettlementService,
    FlutterwaveQueueService,
    FlutterwaveService,
    FlutterwaveProcessor,
  ],
  exports: [
    FlutterwaveClient,
    FlutterwaveService,
  ],
})
export class FlutterwaveModule {}
