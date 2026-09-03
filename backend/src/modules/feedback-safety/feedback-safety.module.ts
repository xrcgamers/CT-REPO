import {
  Module,
} from '@nestjs/common';

import {
  FeedbackSafetyController,
} from './feedback-safety.controller';
import {
  FeedbackSafetyService,
} from './feedback-safety.service';

@Module({
  controllers: [
    FeedbackSafetyController,
  ],
  providers: [
    FeedbackSafetyService,
  ],
  exports: [
    FeedbackSafetyService,
  ],
})
export class FeedbackSafetyModule {}
