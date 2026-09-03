import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { StaffPermissionsGuard } from './guards/staff-permissions.guard';
import { StaffMfaMailerService } from './mail/staff-mfa-mailer.service';
import { StaffAuthController } from './staff-auth.controller';
import { StaffAuthService } from './staff-auth.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [StaffAuthController],
  providers: [
    StaffAuthService,
    StaffMfaMailerService,
    StaffPermissionsGuard,
  ],
  exports: [
  StaffAuthService,
  StaffPermissionsGuard,
  StaffMfaMailerService,
],
})
export class StaffAuthModule {}
