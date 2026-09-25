import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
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
  StaffSearchDto,
} from './dto/staff-search.dto';
import {
  SuspendCaretakerDto,
} from './dto/suspend-caretaker.dto';
import {
  UpdateComplaintDto,
} from './dto/update-complaint.dto';
import {
  UpdateIncidentDto,
} from './dto/update-incident.dto';
import {
  StaffOperationsService,
} from './staff-operations.service';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
export class StaffOperationsController {
  constructor(
    private readonly service:
      StaffOperationsService,
  ) {}

  @Get('dashboard')
  dashboard() {
    return this.service.dashboard();
  }

  @Get('users')
  searchUsers(
    @Query()
    dto: StaffSearchDto,
  ) {
    return this.service.searchUsers(dto);
  }

  @Get('clients/:userId')
  getClient(
    @Param('userId')
    userId: string,
  ) {
    return this.service.getClient(userId);
  }

  @Get('caretakers/:caretakerId')
  getCaretaker(
    @Param('caretakerId')
    caretakerId: string,
  ) {
    return this.service.getCaretaker(
      caretakerId,
    );
  }

  @Get('bookings')
  bookings(
    @Query()
    dto: StaffSearchDto,
  ) {
    return this.service.listBookings(dto);
  }

  @Get('bookings/:bookingId')
  getBookingDetail(
    @Param('bookingId') bookingId: string,
  ) {
    return this.service.getBookingDetail(bookingId);
  }

  @Get('live-operations')
  liveOperations() {
    return this.service.liveOperations();
  }

  @Get('live-operations/:sessionId')
  liveOperationDetail(
    @Param('sessionId') sessionId: string,
  ) {
    return this.service.liveOperationDetail(sessionId);
  }

  @Get('matching')
  @StaffPermissions(
    StaffPermission.MATCHING_MANAGE,
  )
  matching() {
    return this.service.matchingQueue();
  }

  @Get('contracts')
  @StaffPermissions(
    StaffPermission.CONTRACT_MANAGE,
  )
  contracts() {
    return this.service.contractQueue();
  }

  @Get('finance')
  @StaffPermissions(
    StaffPermission.PAYMENT_DISPUTE_MANAGE,
  )
  finance() {
    return this.service.financeQueue();
  }

  @Get('complaints')
  @StaffPermissions(
    StaffPermission.COMPLAINT_MANAGE,
  )
  complaints(
    @Query()
    dto: StaffSearchDto,
  ) {
    return this.service.listComplaints(dto);
  }

  @Get('complaints/:complaintId')
  @StaffPermissions(
    StaffPermission.COMPLAINT_MANAGE,
  )
  getComplaintDetail(
    @Param('complaintId') complaintId: string,
  ) {
    return this.service.getComplaintDetail(complaintId);
  }

  @Patch('complaints/:complaintId')
  @StaffPermissions(
    StaffPermission.COMPLAINT_MANAGE,
  )
  updateComplaint(
    @Req()
    req: StaffRequest,
    @Param('complaintId')
    complaintId: string,
    @Body()
    dto: UpdateComplaintDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.updateComplaint(
      req.user.id,
      complaintId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Get('incidents')
  @StaffPermissions(
    StaffPermission.INCIDENT_REVIEW,
  )
  incidents(
    @Query()
    dto: StaffSearchDto,
  ) {
    return this.service.listIncidents(dto);
  }

  @Get('incidents/:incidentId')
  @StaffPermissions(
    StaffPermission.INCIDENT_REVIEW,
  )
  getIncidentDetail(
    @Param('incidentId') incidentId: string,
  ) {
    return this.service.getIncidentDetail(incidentId);
  }

  @Patch('incidents/:incidentId')
  @StaffPermissions(
    StaffPermission.INCIDENT_REVIEW,
  )
  updateIncident(
    @Req()
    req: StaffRequest,
    @Param('incidentId')
    incidentId: string,
    @Body()
    dto: UpdateIncidentDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.updateIncident(
      req.user.id,
      incidentId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post('caretakers/:caretakerId/suspend')
  @StaffPermissions(
    StaffPermission.CT_SUSPEND,
  )
  suspendCaretaker(
    @Req()
    req: StaffRequest,
    @Param('caretakerId')
    caretakerId: string,
    @Body()
    dto: SuspendCaretakerDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.suspendCaretaker(
      req.user.id,
      caretakerId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Get('audit-logs')
  @StaffPermissions(
    StaffPermission.AUDIT_VIEW,
  )
  auditLogs(
    @Query()
    dto: StaffSearchDto,
  ) {
    return this.service.auditLogs(dto);
  }
}
