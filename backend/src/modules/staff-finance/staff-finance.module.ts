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

@Module({
  imports: [
    StaffAuthModule,
  ],
  controllers: [
    StaffFinanceController,
  ],
  providers: [
    StaffFinanceService,
  ],
  exports: [
    StaffFinanceService,
  ],
})
export class StaffFinanceModule {}
