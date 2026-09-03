import {
  Body,
  Controller,
  Headers,
  Ip,
  Post,
} from '@nestjs/common';
import { StaffLoginDto } from './dto/staff-login.dto';
import { VerifyStaffMfaDto } from './dto/verify-staff-mfa.dto';
import { StaffAuthService } from './staff-auth.service';

@Controller('auth/staff')
export class StaffAuthController {
  constructor(private readonly service: StaffAuthService) {}

  @Post('login')
  login(
    @Body() dto: StaffLoginDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.login(dto, { ipAddress, userAgent });
  }

  @Post('verify-mfa')
  verifyMfa(
    @Body() dto: VerifyStaffMfaDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.verifyMfa(dto, { ipAddress, userAgent });
  }
}
