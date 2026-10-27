// CARETAKE_FINANCE_MVP1_COMPLETION_V1
import {
  Module,
} from '@nestjs/common';

import {
  StaffAuthModule,
} from '../staff-auth/staff-auth.module';
import {
  StaffFinanceController,
} from './staff-finance.controller';
import {
  StaffFinanceService,
} from './staff-finance.service';

import {
  FlutterwaveModule,
} from '../finance/flutterwave/flutterwave.module';

import {
  ContractPayoutDisbursementController,
} from './contract-payout-disbursement.controller';

import {
  ContractPayoutDisbursementService,
} from './contract-payout-disbursement.service';

import {
  CommunicationsModule,
} from '../communications/communications.module';

@Module({
  imports: [
    FlutterwaveModule,
    StaffAuthModule,
    CommunicationsModule,
  ],
  controllers: [
    ContractPayoutDisbursementController,
    StaffFinanceController,
  ],
  providers: [
    ContractPayoutDisbursementService,
    StaffFinanceService,
  ],
  exports: [
    StaffFinanceService,
  ],
})
export class StaffFinanceModule {}
