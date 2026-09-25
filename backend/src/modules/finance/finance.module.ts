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
  ContractFinanceService,
} from './contract-finance.service';
import {
  CommunicationsModule,
} from '../communications/communications.module';

@Module({
  imports: [CommunicationsModule],
  controllers: [
    FinanceController,
    ContractFinanceController,
  ],
  providers: [
    FinanceService,
    ContractFinanceService,
  ],
  exports: [
    FinanceService,
  ],
})
export class FinanceModule {}
