import { Module } from '@nestjs/common';

import { CareCircleAuthorizationService } from './care-circle-authorization.service';
import { CareCircleController } from './care-circle.controller';
import { CareCircleQueryService } from './care-circle-query.service';
import { CareCircleNotificationService } from './care-circle-notification.service';
import { CareCircleService } from './care-circle.service';
import { CareCircleRetentionService } from './care-circle-retention.service';

@Module({
  controllers: [
    CareCircleController,
  ],
  providers: [
    CareCircleService,
    CareCircleAuthorizationService,
    CareCircleQueryService,
    CareCircleRetentionService,
    CareCircleNotificationService,
  ],
  exports: [
    CareCircleService,
    CareCircleAuthorizationService,
    CareCircleQueryService,
    CareCircleRetentionService,
    CareCircleNotificationService,
  ],
})
export class CareCircleModule {}
