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

import { AgreementImportService } from './agreement-import.service';
import { CompleteAgreementImportDto } from './dto/complete-agreement-import.dto';
import { PrepareAgreementImportDto } from './dto/prepare-agreement-import.dto';

interface StaffRequest {
  user: {
    id: string;
    role: string;
    sessionId: string;
  };
}

@Controller('staff/caretaker-agreement-imports')
@UseGuards(JwtAuthGuard, StaffPermissionsGuard)
@StaffPermissions(StaffPermission.CT_REGISTER)
export class AgreementImportController {
  constructor(
    private readonly service: AgreementImportService,
  ) {}

  @Post('prepare')
  prepare(
    @Req() req: StaffRequest,
    @Body() dto: PrepareAgreementImportDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.prepareBatch(
      req.user.id,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Post(':batchId/complete')
  complete(
    @Req() req: StaffRequest,
    @Param('batchId') batchId: string,
    @Body() dto: CompleteAgreementImportDto,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.completeBatch(
      req.user.id,
      batchId,
      dto,
      { ipAddress, userAgent },
    );
  }

  @Get(':batchId')
  getBatch(
    @Param('batchId') batchId: string,
  ) {
    return this.service.getBatch(batchId);
  }
}