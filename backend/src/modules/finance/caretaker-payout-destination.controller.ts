// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_PAYOUT_CADENCE_PHASE_A_V1
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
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
  CaretakerPayoutDestinationService,
} from './caretaker-payout-destination.service';

import {
  UpsertCaretakerPayoutDestinationDto,
} from './dto/upsert-caretaker-payout-destination.dto';

import {
  UpdateCaretakerPayoutCadenceDto,
} from './dto/update-caretaker-payout-cadence.dto';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller(
  'mobile/finance/payout-destinations',
)
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CARETAKER,
)
export class CaretakerPayoutDestinationController {
  constructor(
    private readonly service:
      CaretakerPayoutDestinationService,
  ) {}

  @Get('banks')
  listUgandaBanks(
    @Req()
    req:
      AuthenticatedRequest,
  ) {
    return this.service
      .listUgandaBanks(
        req.user.id,
        req.user.role,
      );
  }

  @Get(
    'banks/:bankId/branches',
  )
  listUgandaBankBranches(
    @Req()
    req:
      AuthenticatedRequest,

    @Param('bankId')
    bankId:
      string,
  ) {
    return this.service
      .listUgandaBankBranches(
        req.user.id,
        req.user.role,
        bankId,
      );
  }

  @Get()
  listMine(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.listMine(
      req.user.id,
      req.user.role,
    );
  }

  /*
   * CARETAKE_PAYOUT_CADENCE_PHASE_A_V1
   */
  @Get('cadence')
  getCadence(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.getCadence(
      req.user.id,
      req.user.role,
    );
  }

  @Put('cadence')
  updateCadence(
    @Req()
    req: AuthenticatedRequest,

    @Body()
    dto:
      UpdateCaretakerPayoutCadenceDto,
  ) {
    return this.service.updateCadence(
      req.user.id,
      req.user.role,
      dto.payoutCadence,
    );
  }

  @Get('default')
  getDefault(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.getDefault(
      req.user.id,
      req.user.role,
    );
  }

  @Put('default')
  upsertDefault(
    @Req()
    req: AuthenticatedRequest,

    @Body()
    dto:
      UpsertCaretakerPayoutDestinationDto,
  ) {
    return this.service.upsertDefault(
      req.user.id,
      req.user.role,
      dto,
    );
  }

  @Delete('default')
  disableDefault(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.disableDefault(
      req.user.id,
      req.user.role,
    );
  }
}
