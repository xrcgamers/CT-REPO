import {
  Module,
} from '@nestjs/common';
import {
  BullModule,
} from '@nestjs/bullmq';

import {
  FLUTTERWAVE_QUEUE,
} from './flutterwave.constants';
import {
  FlutterwaveClient,
} from './flutterwave.client';
import {
  FlutterwaveCommissionController,
} from './flutterwave-commission.controller';
import {
  FlutterwaveProcessor,
} from './flutterwave.processor';
import {
  FlutterwaveQueueService,
} from './flutterwave-queue.service';
import {
  FlutterwaveService,
} from './flutterwave.service';
import {
  FlutterwaveWebhookController,
} from './flutterwave-webhook.controller';

@Module({
  imports: [
    BullModule.registerQueue({
      name:
        FLUTTERWAVE_QUEUE,
    }),
  ],
  controllers: [
    FlutterwaveCommissionController,
    FlutterwaveWebhookController,
  ],
  providers: [
    FlutterwaveClient,
    FlutterwaveQueueService,
    FlutterwaveService,
    FlutterwaveProcessor,
  ],
  exports: [
    FlutterwaveService,
  ],
})
export class FlutterwaveModule {}
