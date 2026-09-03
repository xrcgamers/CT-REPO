import { Module } from '@nestjs/common';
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

@Module({
  imports: [
    BullModule.registerQueue({
      name: SESSION_QUEUE,
    }),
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
