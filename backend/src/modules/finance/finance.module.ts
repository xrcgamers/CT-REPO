// CARETAKE_FINANCE_MVP1_COMPLETION_V1
import {
  Module,
} from '@nestjs/common';

import {
  FinanceController,
} from './finance.controller';

import {
  ContractFinanceController,
} from './contract-finance.controller';
import {
  FinanceService,
} from './finance.service';

import {
  ContractSessionPayoutService,
} from './contract-session-payout.service';

import {
  ContractOvertimeSettlementService,
} from './contract-overtime-settlement.service';

import {
  ContractWeeklyBillingService,
} from './contract-weekly-billing.service';

import {
  ContractFinanceService,
} from './contract-finance.service';
import {
  CommunicationsModule,
} from '../communications/communications.module';

import {
  FlutterwaveModule,
} from './flutterwave/flutterwave.module';

import {
  ContractBillingSettlementService,
} from './contract-billing-settlement.service';

import {
  ContractPayoutController,
} from './contract-payout.controller';

import {
  ContractPayoutQueryService,
} from './contract-payout-query.service';

import {
  CaretakerPayoutDestinationController,
} from './caretaker-payout-destination.controller';

import {
  CaretakerPayoutDestinationService,
} from './caretaker-payout-destination.service';

@Module({
  imports: [
    CommunicationsModule,
    FlutterwaveModule,
  ],
  controllers: [
    CaretakerPayoutDestinationController,
    FinanceController,
    ContractFinanceController,
      ContractPayoutController,
  ],
  providers: [
    CaretakerPayoutDestinationService,
    ContractPayoutQueryService,
    FinanceService,
    ContractFinanceService,
    ContractWeeklyBillingService,
    ContractBillingSettlementService,
    ContractSessionPayoutService,
      ContractOvertimeSettlementService,
  ],
  exports: [
    FinanceService,
    ContractSessionPayoutService,
      ContractOvertimeSettlementService,
  ],
})
export class FinanceModule {}
