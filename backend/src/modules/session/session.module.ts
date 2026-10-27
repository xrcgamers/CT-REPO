import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module';
import { BullModule } from '@nestjs/bullmq';

import {
  SESSION_QUEUE,
} from './session.constants';
import {
  SessionController,
} from './session.controller';
import {
  SessionProcessor,
} from './session.processor';
import {
  SessionQueueService,
} from './session-queue.service';
import {
  SessionService,
} from './session.service';
import { CareCircleModule } from '../care-circle/care-circle.module';
import {
  ActivitiesModule,
} from '../activities/activities.module';
import {
  CommunicationsModule,
} from '../communications/communications.module';

@Module({
  imports: [
    FinanceModule,
    CareCircleModule,
    BullModule.registerQueue({
      name: SESSION_QUEUE,
    }),
    ActivitiesModule,
    CommunicationsModule,
  ],
  controllers: [
    SessionController,
  ],
  providers: [
    SessionService,
    SessionQueueService,
    SessionProcessor,
  ],
  exports: [
    SessionService,
  ],
})
export class SessionModule {}
