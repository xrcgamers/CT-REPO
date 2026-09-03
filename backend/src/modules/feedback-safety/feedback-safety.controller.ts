import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  Roles,
} from '../auth/decorators/roles.decorator';
import {
  RolesGuard,
} from '../auth/guards/roles.guard';

import {
  CreateComplaintDto,
} from './dto/create-complaint.dto';
import {
  CreateFeedbackDto,
} from './dto/create-feedback.dto';
import {
  CreateIncidentDto,
} from './dto/create-incident.dto';
import {
  RespondToComplaintDto,
} from './dto/respond-to-complaint.dto';
import {
  UpdateFeedbackDto,
} from './dto/update-feedback.dto';
import {
  FeedbackSafetyService,
} from './feedback-safety.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class FeedbackSafetyController {
  constructor(
    private readonly service:
      FeedbackSafetyService,
  ) {}

  @Post('sessions/:sessionId/feedback')
  createFeedback(
    @Req() req: AuthenticatedRequest,
    @Param('sessionId') sessionId: string,
    @Body() dto: CreateFeedbackDto,
  ) {
    return this.service.createFeedback(
      req.user.id,
      req.user.role,
      sessionId,
      dto,
    );
  }

  @Patch('feedback/:feedbackId')
  updateFeedback(
    @Req() req: AuthenticatedRequest,
    @Param('feedbackId') feedbackId: string,
    @Body() dto: UpdateFeedbackDto,
  ) {
    return this.service.updateFeedback(
      req.user.id,
      req.user.role,
      feedbackId,
      dto,
    );
  }

  @Get('feedback/mine')
  listMyFeedback(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.listMyFeedback(
      req.user.id,
      req.user.role,
    );
  }

  @Post('complaints')
  createComplaint(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateComplaintDto,
  ) {
    return this.service.createComplaint(
      req.user.id,
      req.user.role,
      dto,
    );
  }

  @Get('complaints/mine')
  listMyComplaints(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.listMyComplaints(
      req.user.id,
      req.user.role,
    );
  }

  @Post('complaints/:complaintId/respond')
  respondToComplaint(
    @Req() req: AuthenticatedRequest,
    @Param('complaintId') complaintId: string,
    @Body() dto: RespondToComplaintDto,
  ) {
    return this.service.respondToComplaint(
      req.user.id,
      req.user.role,
      complaintId,
      dto,
    );
  }

  @Post('incidents')
  createIncident(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateIncidentDto,
  ) {
    return this.service.createIncident(
      req.user.id,
      req.user.role,
      dto,
    );
  }

  @Get('incidents/mine')
  listMyIncidents(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.listMyIncidents(
      req.user.id,
      req.user.role,
    );
  }
}
