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
import {
  CompleteCaretakerProfilePhotoUploadDto,
  RequestCaretakerProfilePhotoUploadDto,
} from './dto/caretaker-profile-photo.dto';
import { BulkAcceptCandidatesDto } from './dto/bulk-accept-candidates.dto';
import { AssessCandidateRequirementDto } from './dto/assess-candidate-requirement.dto';
import { CandidateDecisionReasonDto } from './dto/candidate-decision-reason.dto';
import { CreateCandidateOverrideDto } from './dto/create-candidate-override.dto';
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


  @Post('staff/caretaker-candidates/:candidateId/reviews')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  startV2Review(@Req() req: StaffRequest, @Param('candidateId') candidateId: string,
    @Ip() ipAddress: string, @Headers('user-agent') userAgent?: string) {
    return this.service.startV2Review(req.user.id, candidateId, { ipAddress, userAgent });
  }

  @Get('staff/caretaker-candidates/:candidateId/v2-readiness')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  getV2Readiness(@Param('candidateId') candidateId: string) {
    return this.service.getV2Readiness(candidateId);
  }

  @Put('staff/caretaker-candidates/:candidateId/requirements/:requirementCode')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  assessV2Requirement(@Req() req: StaffRequest, @Param('candidateId') candidateId: string,
    @Param('requirementCode') requirementCode: string, @Body() dto: AssessCandidateRequirementDto,
    @Ip() ipAddress: string, @Headers('user-agent') userAgent?: string) {
    return this.service.setV2Requirement(req.user.id, candidateId, requirementCode, dto, { ipAddress, userAgent });
  }

  @Post('staff/caretaker-candidates/:candidateId/overrides')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_OVERRIDE)
  grantV2Override(@Req() req: StaffRequest, @Param('candidateId') candidateId: string,
    @Body() dto: CreateCandidateOverrideDto, @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string) {
    return this.service.grantV2Override(req.user.id, candidateId, dto, { ipAddress, userAgent });
  }

  @Post('staff/caretaker-candidates/:candidateId/overrides/:overrideId/revoke')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_OVERRIDE)
  revokeV2Override(@Req() req: StaffRequest, @Param('candidateId') candidateId: string,
    @Param('overrideId') overrideId: string, @Body() dto: CandidateDecisionReasonDto,
    @Ip() ipAddress: string, @Headers('user-agent') userAgent?: string) {
    return this.service.revokeV2Override(req.user.id, candidateId, overrideId, dto.reason, { ipAddress, userAgent });
  }

  @Post('staff/caretaker-candidates/:candidateId/reject')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  rejectV2Candidate(@Req() req: StaffRequest, @Param('candidateId') candidateId: string,
    @Body() dto: CandidateDecisionReasonDto, @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string) {
    return this.service.rejectV2Candidate(req.user.id, candidateId, dto.reason, { ipAddress, userAgent });
  }

  @Post('staff/caretaker-candidates/:candidateId/reopen')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  reopenV2Candidate(@Req() req: StaffRequest, @Param('candidateId') candidateId: string,
    @Ip() ipAddress: string, @Headers('user-agent') userAgent?: string) {
    return this.service.reopenV2Candidate(req.user.id, candidateId, { ipAddress, userAgent });
  }

  @Post('staff/caretaker-candidates/:candidateId/accept')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  acceptV2Candidate(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body() dto: RegisterCandidateDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.acceptV2Candidate(req.user.id, candidateId, dto, { ipAddress, userAgent });
  }

  @Post('staff/caretaker-candidates/bulk-accept')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  bulkAcceptV2Candidates(
    @Req() req: StaffRequest,
    @Body() dto: BulkAcceptCandidatesDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.bulkAcceptV2Candidates(req.user.id, dto.candidateIds, { ipAddress, userAgent });
  }

  @Get('staff/caretakers/:caretakerId/profile-photo')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  getCaretakerProfilePhoto(
    @Param('caretakerId') caretakerId: string,
  ) {
    return this.service.getProfilePhoto(
      caretakerId,
    );
  }

  @Post('staff/caretakers/:caretakerId/profile-photo/upload-url')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  requestCaretakerProfilePhotoUpload(
    @Req() req: StaffRequest,
    @Param('caretakerId') caretakerId: string,
    @Body() dto: RequestCaretakerProfilePhotoUploadDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.requestProfilePhotoUpload(
      req.user.id,
      caretakerId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post('staff/caretakers/:caretakerId/profile-photo/complete')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  completeCaretakerProfilePhotoUpload(
    @Req() req: StaffRequest,
    @Param('caretakerId') caretakerId: string,
    @Body() dto: CompleteCaretakerProfilePhotoUploadDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.completeProfilePhotoUpload(
      req.user.id,
      caretakerId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post('staff/caretakers/:caretakerId/profile-photo/remove')
  @UseGuards(JwtAuthGuard, StaffPermissionsGuard)
  @StaffPermissions(StaffPermission.CT_REGISTER)
  removeCaretakerProfilePhoto(
    @Req() req: StaffRequest,
    @Param('caretakerId') caretakerId: string,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.removeProfilePhoto(
      req.user.id,
      caretakerId,
      {
        ipAddress,
        userAgent,
      },
    );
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
