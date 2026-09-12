import {
  Module,
} from '@nestjs/common';

import {
  StaffAuthModule,
} from '../staff-auth/staff-auth.module';
import { SessionModule } from '../session/session.module';

import {
  StaffOperationsController,
} from './staff-operations.controller';

import {
  StaffOperationsService,
} from './staff-operations.service';

@Module({
  imports: [
    StaffAuthModule,
    SessionModule,
  ],

  controllers: [
    StaffOperationsController,
  ],

  providers: [
    StaffOperationsService,
  ],

  exports: [
    StaffOperationsService,
  ],
})
export class StaffOperationsModule {}