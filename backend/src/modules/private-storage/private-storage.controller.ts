import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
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
  CompleteSafetyEvidenceDto,
} from './dto/complete-safety-evidence.dto';
import {
  CreateSessionEvidenceUploadDto,
} from './dto/create-session-evidence-upload.dto';
import {
  RequestUploadDto,
} from './dto/request-upload.dto';
import {
  PrivateStorageAccessService,
} from './private-storage-access.service';

interface AuthRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller()
export class PrivateStorageController {
  constructor(
    private readonly access:
      PrivateStorageAccessService,
  ) {}

  @Post(
    'staff/caretakers/:caretakerId/documents/upload-url',
  )
  @UseGuards(
    JwtAuthGuard,
    StaffPermissionsGuard,
  )
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  createCaretakerDocumentUpload(
    @Param('caretakerId')
    caretakerId: string,
    @Body()
    dto: RequestUploadDto,
  ) {
    return this.access.createCaretakerDocumentUpload(
      caretakerId,
      dto,
    );
  }

  @Get(
    'staff/caretakers/:caretakerId/documents/:documentId/download-url',
  )
  @UseGuards(
    JwtAuthGuard,
    StaffPermissionsGuard,
  )
  @StaffPermissions(
    StaffPermission.CT_EDIT,
  )
  caretakerDocumentDownload(
    @Param('caretakerId')
    caretakerId: string,
    @Param('documentId')
    documentId: string,
  ) {
    return this.access.caretakerDocumentDownload(
      caretakerId,
      documentId,
    );
  }

  @Post(
    'mobile/sessions/:sessionId/evidence/upload-url',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  createSessionEvidenceUpload(
    @Req()
    req: AuthRequest,
    @Param('sessionId')
    sessionId: string,
    @Body()
    dto: CreateSessionEvidenceUploadDto,
  ) {
    return this.access.createSessionEvidenceUpload(
      req.user.id,
      req.user.role,
      sessionId,
      dto,
    );
  }

  @Post(
    'mobile/evidence/:evidenceId/complete',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  completeSessionEvidence(
    @Req()
    req: AuthRequest,
    @Param('evidenceId')
    evidenceId: string,
  ) {
    return this.access.completeSessionEvidence(
      req.user.id,
      req.user.role,
      evidenceId,
    );
  }

  @Get(
    'mobile/evidence/:evidenceId/download-url',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  sessionEvidenceDownload(
    @Req()
    req: AuthRequest,
    @Param('evidenceId')
    evidenceId: string,
  ) {
    return this.access.sessionEvidenceDownload(
      req.user.id,
      req.user.role,
      evidenceId,
    );
  }

  @Post(
    'mobile/complaints/:complaintId/evidence/upload-url',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  complaintEvidenceUpload(
    @Req()
    req: AuthRequest,
    @Param('complaintId')
    complaintId: string,
    @Body()
    dto: RequestUploadDto,
  ) {
    return this.access.createComplaintEvidenceUpload(
      req.user.id,
      req.user.role,
      complaintId,
      dto,
    );
  }

  @Post(
    'mobile/complaints/:complaintId/evidence/complete',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  complaintEvidenceComplete(
    @Req()
    req: AuthRequest,
    @Param('complaintId')
    complaintId: string,
    @Body()
    dto: CompleteSafetyEvidenceDto,
  ) {
    return this.access.completeComplaintEvidence(
      req.user.id,
      req.user.role,
      complaintId,
      dto,
    );
  }

  @Get(
    'mobile/complaint-evidence/:evidenceId/download-url',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  complaintEvidenceDownload(
    @Req()
    req: AuthRequest,
    @Param('evidenceId')
    evidenceId: string,
  ) {
    return this.access.complaintEvidenceDownload(
      req.user.id,
      req.user.role,
      evidenceId,
    );
  }

  @Post(
    'mobile/incidents/:incidentId/evidence/upload-url',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  incidentEvidenceUpload(
    @Req()
    req: AuthRequest,
    @Param('incidentId')
    incidentId: string,
    @Body()
    dto: RequestUploadDto,
  ) {
    return this.access.createIncidentEvidenceUpload(
      req.user.id,
      req.user.role,
      incidentId,
      dto,
    );
  }

  @Post(
    'mobile/incidents/:incidentId/evidence/complete',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  incidentEvidenceComplete(
    @Req()
    req: AuthRequest,
    @Param('incidentId')
    incidentId: string,
    @Body()
    dto: CompleteSafetyEvidenceDto,
  ) {
    return this.access.completeIncidentEvidence(
      req.user.id,
      req.user.role,
      incidentId,
      dto,
    );
  }

  @Get(
    'mobile/incident-evidence/:evidenceId/download-url',
  )
  @UseGuards(
    JwtAuthGuard,
  )
  incidentEvidenceDownload(
    @Req()
    req: AuthRequest,
    @Param('evidenceId')
    evidenceId: string,
  ) {
    return this.access.incidentEvidenceDownload(
      req.user.id,
      req.user.role,
      evidenceId,
    );
  }
}
