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
  ContractAmendmentService,
} from './contract-amendment.service';
import {
  ContractCompensationService,
} from './contract-compensation.service';
import {
  ApproveContractCompensationDto,
} from './dto/approve-contract-compensation.dto';
import {
  CreateContractAmendmentDto,
} from './dto/create-contract-amendment.dto';
import {
  RejectContractAmendmentDto,
} from './dto/reject-contract-amendment.dto';
import {
  RequestContractCompensationDto,
} from './dto/request-contract-compensation.dto';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller()
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
export class ContractLifecycleController {
  constructor(
    private readonly amendments:
      ContractAmendmentService,
    private readonly compensation:
      ContractCompensationService,
  ) {}

  @Post(
    'mobile/contracts/:contractId/amendments',
  )
  @Roles(
    Role.CLIENT,
    Role.CARETAKER,
  )
  requestAmendment(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Body()
    dto: CreateContractAmendmentDto,
  ) {
    return this.amendments.request(
      req.user.id,
      req.user.role,
      contractId,
      dto,
    );
  }

  @Get(
    'mobile/contracts/:contractId/amendments',
  )
  @Roles(
    Role.CLIENT,
    Role.CARETAKER,
  )
  listAmendments(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
  ) {
    return this.amendments.list(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  @Patch(
    'mobile/contract-amendments/:amendmentId/acknowledge',
  )
  @Roles(
    Role.CLIENT,
    Role.CARETAKER,
  )
  acknowledgeAmendment(
    @Req()
    req: AuthenticatedRequest,
    @Param('amendmentId')
    amendmentId: string,
  ) {
    return this.amendments.acknowledge(
      req.user.id,
      req.user.role,
      amendmentId,
    );
  }

  @Post(
    'staff/contract-amendments/:amendmentId/approve',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
  )
  approveAmendment(
    @Req()
    req: AuthenticatedRequest,
    @Param('amendmentId')
    amendmentId: string,
  ) {
    return this.amendments.approve(
      req.user.id,
      req.user.role,
      amendmentId,
    );
  }

  @Post(
    'staff/contract-amendments/:amendmentId/reject',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
  )
  rejectAmendment(
    @Req()
    req: AuthenticatedRequest,
    @Param('amendmentId')
    amendmentId: string,
    @Body()
    dto: RejectContractAmendmentDto,
  ) {
    return this.amendments.reject(
      req.user.role,
      amendmentId,
      dto,
    );
  }

  @Post(
    'mobile/contracts/:contractId/compensations',
  )
  @Roles(
    Role.CLIENT,
    Role.CARETAKER,
  )
  requestCompensation(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Body()
    dto: RequestContractCompensationDto,
  ) {
    return this.compensation.request(
      req.user.id,
      req.user.role,
      contractId,
      dto,
    );
  }

  @Get(
    'mobile/contracts/:contractId/compensations',
  )
  @Roles(
    Role.CLIENT,
    Role.CARETAKER,
  )
  listCompensations(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
  ) {
    return this.compensation.listForContract(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  @Post(
    'staff/contract-compensations/:compensationId/approve',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
  )
  approveCompensation(
    @Req()
    req: AuthenticatedRequest,
    @Param('compensationId')
    compensationId: string,
    @Body()
    dto: ApproveContractCompensationDto,
  ) {
    return this.compensation.approve(
      req.user.id,
      req.user.role,
      compensationId,
      dto,
    );
  }

  @Post(
    'staff/contract-compensations/:compensationId/mark-refund-paid',
  )
  @Roles(
    Role.ADMIN,
  )
  markRefundPaid(
    @Req()
    req: AuthenticatedRequest,
    @Param('compensationId')
    compensationId: string,
  ) {
    return this.compensation.markRefundPaid(
      req.user.id,
      req.user.role,
      compensationId,
    );
  }
}
