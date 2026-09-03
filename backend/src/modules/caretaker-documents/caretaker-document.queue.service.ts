import {
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import {
  InjectQueue,
} from '@nestjs/bullmq';
import {
  Queue,
} from 'bullmq';

export const CARETAKER_DOCUMENT_QUEUE =
  'caretaker-document-maintenance';

export const CARETAKER_DOCUMENT_MAINTENANCE_JOB =
  'document-expiry-maintenance';

@Injectable()
export class CaretakerDocumentQueueService
  implements OnModuleInit
{
  constructor(
    @InjectQueue(
      CARETAKER_DOCUMENT_QUEUE,
    )
    private readonly queue:
      Queue,
  ) {}

  async onModuleInit() {
    await this.queue.upsertJobScheduler(
      'caretaker-document-expiry-v1',
      {
        pattern:
          '0 15 3 * * *',
        tz:
          'Africa/Kampala',
      },
      {
        name:
          CARETAKER_DOCUMENT_MAINTENANCE_JOB,
        data:
          {},
        opts: {
          attempts:
            3,
          backoff: {
            type:
              'exponential',
            delay:
              30_000,
          },
          removeOnComplete:
            50,
          removeOnFail:
            100,
        },
      },
    );
  }
}
