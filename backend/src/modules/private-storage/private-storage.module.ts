import {
  Module,
} from '@nestjs/common';

import {
  StaffAuthModule,
} from '../staff-auth/staff-auth.module';
import {
  PrivateStorageAccessService,
} from './private-storage-access.service';
import {
  PrivateStorageController,
} from './private-storage.controller';
import {
  PrivateStorageService,
} from './private-storage.service';

@Module({
  imports: [
    StaffAuthModule,
  ],
  controllers: [
    PrivateStorageController,
  ],
  providers: [
    PrivateStorageService,
    PrivateStorageAccessService,
  ],
  exports: [
    PrivateStorageService,
    PrivateStorageAccessService,
  ],
})
export class PrivateStorageModule {}
