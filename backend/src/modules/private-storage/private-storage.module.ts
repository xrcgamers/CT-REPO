import {
  Module,
} from '@nestjs/common';

import {
  APP_INTERCEPTOR,
} from '@nestjs/core';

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

import {
  ProfilePhotoResponseInterceptor,
} from './profile-photo-response.interceptor';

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

    {
      provide:
        APP_INTERCEPTOR,

      useClass:
        ProfilePhotoResponseInterceptor,
    },
  ],

  exports: [
    PrivateStorageService,
    PrivateStorageAccessService,
  ],
})
export class PrivateStorageModule {}
