import { Module } from '@nestjs/common';
import { ActivityPolicyService } from './activity-policy.service';
import { AdminActivityTemplatesController, ClientActivityTemplatesController } from './activities.controller';

@Module({
  controllers: [AdminActivityTemplatesController, ClientActivityTemplatesController],
  providers: [ActivityPolicyService],
  exports: [ActivityPolicyService],
})
export class ActivitiesModule {}
