import {
  Module,
} from '@nestjs/common';

import {
  StaffAuthModule,
} from '../staff-auth/staff-auth.module';
import {
  StaffContractsController,
} from './staff-contracts.controller';
import {
  StaffContractsService,
} from './staff-contracts.service';

@Module({
  imports: [
    StaffAuthModule,
  ],
  controllers: [
    StaffContractsController,
  ],
  providers: [
    StaffContractsService,
  ],
  exports: [
    StaffContractsService,
  ],
})
export class StaffContractsModule {}
