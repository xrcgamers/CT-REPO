import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CandidateStatus, StaffPermission } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { ActivateCaretakerDto } from './dto/activate-caretaker.dto';
import { CreateCandidateDto } from './dto/create-candidate.dto';
import { RegisterCandidateDto } from './dto/register-candidate.dto';
import { ReviewCandidateDto } from './dto/review-candidate.dto';
import { UpdateCandidateServicesDto } from './dto/update-candidate-services.dto';
import { CaretakerRegistrationService } from './caretaker-registration.service';

interface StaffRequest {
  user: {
    id: string;
    role: string;
    sessionId: string;
  };
}

@Controller()
export class CaretakerRegistrationController {
  constructor(private readonly service: CaretakerRegistrationService) {}

  @Post('staff/caretaker-candidates')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  createCandidate(
    @Req() req: StaffRequest,
    @Body() dto: CreateCandidateDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.createCandidate(req.user.id, dto, { ipAddress, userAgent });
  }

  @Get('staff/caretaker-candidates')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  listCandidates(@Query('status') status?: CandidateStatus) {
    return this.service.listCandidates(status);
  }

  @Get('staff/caretaker-candidates/:candidateId')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  getCandidate(@Param('candidateId') candidateId: string) {
    return this.service.getCandidate(candidateId);
  }

  @Get('staff/caretaker-candidates/:candidateId/readiness')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  readiness(@Param('candidateId') candidateId: string) {
    return this.service.getReadiness(candidateId);
  }

  @Put('staff/caretaker-candidates/:candidateId/services')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  setServices(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body() dto: UpdateCandidateServicesDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.setServices(req.user.id, candidateId, dto, {
      ipAddress,
      userAgent,
    });
  }

  @Post('staff/caretaker-candidates/:candidateId/needs-review')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  needsReview(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body() dto: ReviewCandidateDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.markNeedsReview(req.user.id, candidateId, dto.reason, {
      ipAddress,
      userAgent,
    });
  }

  @Post('staff/caretaker-candidates/:candidateId/clear-duplicate')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  clearDuplicate(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body() dto: ReviewCandidateDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.clearDuplicateReview(
      req.user.id,
      candidateId,
      dto.reason,
      { ipAddress, userAgent },
    );
  }

  @Post('staff/caretaker-candidates/:candidateId/register')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  register(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body() dto: RegisterCandidateDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.register(req.user.id, candidateId, dto, {
      ipAddress,
      userAgent,
    });
  }

  @Post('staff/caretakers/:caretakerId/resend-activation')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  resendActivation(
    @Req() req: StaffRequest,
    @Param('caretakerId') caretakerId: string,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.resendActivation(req.user.id, caretakerId, {
      ipAddress,
      userAgent,
    });
  }

  @Post('auth/caretaker/activate')
  activate(
    @Body() dto: ActivateCaretakerDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.activate(dto, { ipAddress, userAgent });
  }
}
