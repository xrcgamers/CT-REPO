import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ServiceType,
  StaffPermission,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  StaffPermissions,
} from '../staff-auth/decorators/staff-permissions.decorator';
import {
  StaffPermissionsGuard,
} from '../staff-auth/guards/staff-permissions.guard';
import {
  CaretakerDocumentService,
} from './caretaker-document.service';
import {
  CreateCaretakerDocumentDto,
} from './dto/create-caretaker-document.dto';
import {
  RejectCaretakerDocumentDto,
} from './dto/reject-caretaker-document.dto';
import {
  UpdateCaretakerServiceDto,
} from './dto/update-caretaker-service.dto';
import {
  VerifyCaretakerDocumentDto,
} from './dto/verify-caretaker-document.dto';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff/caretakers')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
export class CaretakerDocumentController {
  constructor(
    private readonly service:
      CaretakerDocumentService,
  ) {}

  @Get(':caretakerId/documents')
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  list(
    @Param('caretakerId')
    caretakerId: string,
  ) {
    return this.service.listCaretakerDocuments(
      caretakerId,
    );
  }

  @Get(':caretakerId/eligibility')
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  eligibility(
    @Param('caretakerId')
    caretakerId: string,
  ) {
    return this.service.getEligibility(
      caretakerId,
    );
  }

  @Post(':caretakerId/documents')
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  add(
    @Req()
    req: StaffRequest,
    @Param('caretakerId')
    caretakerId: string,
    @Body()
    dto: CreateCaretakerDocumentDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.addDocument(
      req.user.id,
      caretakerId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(':caretakerId/documents/:documentId/verify')
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  verify(
    @Req()
    req: StaffRequest,
    @Param('documentId')
    documentId: string,
    @Body()
    dto: VerifyCaretakerDocumentDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.verifyDocument(
      req.user.id,
      documentId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(':caretakerId/documents/:documentId/reject')
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  reject(
    @Req()
    req: StaffRequest,
    @Param('documentId')
    documentId: string,
    @Body()
    dto: RejectCaretakerDocumentDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.rejectDocument(
      req.user.id,
      documentId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Patch(':caretakerId/services/:serviceType')
  @StaffPermissions(
    StaffPermission.CT_SUSPEND,
  )
  updateService(
    @Req()
    req: StaffRequest,
    @Param('caretakerId')
    caretakerId: string,
    @Param('serviceType')
    serviceType: ServiceType,
    @Body()
    dto: UpdateCaretakerServiceDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.setServiceActive(
      req.user.id,
      caretakerId,
      serviceType,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }
}
