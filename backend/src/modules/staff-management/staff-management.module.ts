import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

import { StaffAuthModule } from '../staff-auth/staff-auth.module';
import { StaffInviteController } from './staff-invite.controller';
import { StaffManagementController } from './staff-management.controller';
import { CaretakerProfilePhotoController } from './caretaker-profile-photo.controller';
import { StaffManagementService } from './staff-management.service';

@Module({
  imports: [
    ConfigModule,
    StaffAuthModule,
  ],
  controllers: [
    StaffManagementController,
    CaretakerProfilePhotoController,
    StaffInviteController,
  ],
  providers: [
    StaffManagementService,
  ],
})
export class StaffManagementModule {}