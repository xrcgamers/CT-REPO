import {
  Module,
} from '@nestjs/common';
import {
  BullModule,
} from '@nestjs/bullmq';

import {
  StaffAuthModule,
} from '../staff-auth/staff-auth.module';
import {
  CaretakerDocumentController,
} from './caretaker-document.controller';
import {
  CaretakerDocumentProcessor,
} from './caretaker-document.processor';
import {
  CARETAKER_DOCUMENT_QUEUE,
  CaretakerDocumentQueueService,
} from './caretaker-document.queue.service';
import {
  CaretakerDocumentService,
} from './caretaker-document.service';

@Module({
  imports: [
    StaffAuthModule,
    BullModule.registerQueue({
      name:
        CARETAKER_DOCUMENT_QUEUE,
    }),
  ],
  controllers: [
    CaretakerDocumentController,
  ],
  providers: [
    CaretakerDocumentService,
    CaretakerDocumentQueueService,
    CaretakerDocumentProcessor,
  ],
  exports: [
    CaretakerDocumentService,
  ],
})
export class CaretakerDocumentModule {}
