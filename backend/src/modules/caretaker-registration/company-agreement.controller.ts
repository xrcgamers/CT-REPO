import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { StaffPermission } from '@prisma/client';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { CompanyAgreementService } from './company-agreement.service';
import { CompleteCompanyAgreementUploadDto } from './dto/complete-company-agreement-upload.dto';
import { RequestCompanyAgreementUploadDto } from './dto/request-company-agreement-upload.dto';
import { VerifyCompanyAgreementDto } from './dto/verify-company-agreement.dto';

interface StaffRequest {
  user: {
    id: string;
    role: string;
    sessionId: string;
  };
}

@Controller('staff/caretaker-candidates/:candidateId/company-agreements')
@UseGuards(JwtAuthGuard, StaffPermissionsGuard)
@StaffPermissions(StaffPermission.CT_REGISTER)
export class CompanyAgreementController {
  constructor(
    private readonly service: CompanyAgreementService,
  ) {}

  @Post('request-upload')
  requestUpload(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body() dto: RequestCompanyAgreementUploadDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.requestUpload(
      req.user.id,
      candidateId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Post('complete-upload')
  completeUpload(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Body()
    body: {
      request: RequestCompanyAgreementUploadDto;
      upload: CompleteCompanyAgreementUploadDto;
    },
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.completeUpload(
      req.user.id,
      candidateId,
      body.request,
      body.upload,
      { ipAddress, userAgent },
    );
  }

  @Get()
  list(
    @Param('candidateId') candidateId: string,
  ) {
    return this.service.listCandidateAgreements(candidateId);
  }

  @Post(':agreementId/verify')
  verify(
    @Req() req: StaffRequest,
    @Param('candidateId') candidateId: string,
    @Param('agreementId') agreementId: string,
    @Body() dto: VerifyCompanyAgreementDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.verifyAgreement(
      req.user.id,
      candidateId,
      agreementId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Get(':agreementId/download')
  download(
    @Param('candidateId') candidateId: string,
    @Param('agreementId') agreementId: string,
  ) {
    return this.service.downloadAgreement(
      candidateId,
      agreementId,
    );
  }
}
