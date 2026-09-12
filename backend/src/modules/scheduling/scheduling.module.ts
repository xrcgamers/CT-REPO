import {
  Global,
  Module,
} from '@nestjs/common';

import {
  CaretakerScheduleService,
} from './caretaker-schedule.service';

@Global()
@Module({
  providers: [
    CaretakerScheduleService,
  ],

  exports: [
    CaretakerScheduleService,
  ],
})
export class SchedulingModule {}