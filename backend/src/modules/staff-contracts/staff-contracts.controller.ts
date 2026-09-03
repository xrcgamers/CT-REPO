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
  AssignReliefDto,
} from './dto/assign-relief.dto';
import {
  DecideAmendmentDto,
} from './dto/decide-amendment.dto';
import {
  DecideCompensationDto,
} from './dto/decide-compensation.dto';
import {
  StaffContractReasonDto,
} from './dto/staff-contract-reason.dto';
import {
  StaffContractsService,
} from './staff-contracts.service';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff/contracts')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
export class StaffContractsController {
  constructor(
    private readonly service:
      StaffContractsService,
  ) {}

  @Get(':contractId')
  @StaffPermissions(
    StaffPermission.CONTRACT_MANAGE,
  )
  detail(
    @Param('contractId')
    contractId: string,
  ) {
    return this.service.detail(
      contractId,
    );
  }

  @Post(':contractId/cancel')
  @StaffPermissions(
    StaffPermission.CONTRACT_MANAGE,
  )
  cancel(
    @Req() req: StaffRequest,
    @Param('contractId')
    contractId: string,
    @Body()
    dto: StaffContractReasonDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.cancelContract(
      req.user.id,
      contractId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(':contractId/terminate')
  @StaffPermissions(
    StaffPermission.CONTRACT_MANAGE,
  )
  terminate(
    @Req() req: StaffRequest,
    @Param('contractId')
    contractId: string,
    @Body()
    dto: StaffContractReasonDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.terminateContract(
      req.user.id,
      contractId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Patch(
    'amendments/:amendmentId/decision',
  )
  @StaffPermissions(
    StaffPermission.CONTRACT_MANAGE,
  )
  decideAmendment(
    @Req() req: StaffRequest,
    @Param('amendmentId')
    amendmentId: string,
    @Body()
    dto: DecideAmendmentDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.decideAmendment(
      req.user.id,
      amendmentId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Patch(
    'compensations/:compensationId/decision',
  )
  @StaffPermissions(
    StaffPermission.COMPENSATION_MANAGE,
  )
  decideCompensation(
    @Req() req: StaffRequest,
    @Param('compensationId')
    compensationId: string,
    @Body()
    dto: DecideCompensationDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.decideCompensation(
      req.user.id,
      compensationId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(
    'sessions/:contractSessionId/assign-relief',
  )
  @StaffPermissions(
    StaffPermission.CONTRACT_MANAGE,
    StaffPermission.MATCHING_MANAGE,
  )
  assignRelief(
    @Req() req: StaffRequest,
    @Param('contractSessionId')
    contractSessionId: string,
    @Body()
    dto: AssignReliefDto,
    @Ip()
    ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.assignRelief(
      req.user.id,
      contractSessionId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }
}
