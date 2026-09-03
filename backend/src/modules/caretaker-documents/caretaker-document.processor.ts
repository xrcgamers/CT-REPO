import {
  Processor,
  WorkerHost,
} from '@nestjs/bullmq';
import {
  Job,
} from 'bullmq';

import {
  CaretakerDocumentService,
} from './caretaker-document.service';
import {
  CARETAKER_DOCUMENT_MAINTENANCE_JOB,
  CARETAKER_DOCUMENT_QUEUE,
} from './caretaker-document.queue.service';

@Processor(
  CARETAKER_DOCUMENT_QUEUE,
)
export class CaretakerDocumentProcessor
  extends WorkerHost
{
  constructor(
    private readonly service:
      CaretakerDocumentService,
  ) {
    super();
  }

  async process(
    job: Job,
  ) {
    if (
      job.name ===
      CARETAKER_DOCUMENT_MAINTENANCE_JOB
    ) {
      return this.service.runExpiryMaintenance();
    }

    return null;
  }
}
