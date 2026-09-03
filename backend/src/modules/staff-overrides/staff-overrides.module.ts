import { Module } from '@nestjs/common';

import { MatchingModule } from '../matching/matching.module';
import { StaffAuthModule } from '../staff-auth/staff-auth.module';
import { StaffOverridesController } from './staff-overrides.controller';
import { StaffOverridesService } from './staff-overrides.service';

@Module({
  imports: [
    StaffAuthModule,
    MatchingModule,
  ],
  controllers: [
    StaffOverridesController,
  ],
  providers: [
    StaffOverridesService,
  ],
})
export class StaffOverridesModule {}
