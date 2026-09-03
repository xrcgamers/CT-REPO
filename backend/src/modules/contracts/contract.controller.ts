import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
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
  CancelContractSessionDto,
} from './dto/cancel-contract-session.dto';
import {
  CreateContractDto,
} from './dto/create-contract.dto';
import {
  RequestContractTimeChangeDto,
} from './dto/request-contract-time-change.dto';
import {
  RequestReliefDto,
} from './dto/request-relief.dto';
import {
  ContractService,
} from './contract.service';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
  ip?: string;
}

@Controller('mobile/contracts')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
  Role.CARETAKER,
)
export class ContractController {
  constructor(
    private readonly service:
      ContractService,
  ) {}

  @Post()
  create(
    @Req()
    req: AuthenticatedRequest,
    @Body()
    dto: CreateContractDto,
  ) {
    return this.service.createContract(
      req.user.id,
      req.user.role,
      dto,
    );
  }

  @Get()
  list(
    @Req()
    req: AuthenticatedRequest,
  ) {
    return this.service.listMyContracts(
      req.user.id,
      req.user.role,
    );
  }

  @Get(':contractId')
  get(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
  ) {
    return this.service.getContract(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  @Post(':contractId/client-accept')
  clientAccept(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.clientAcceptContract(
      req.user.id,
      req.user.role,
      contractId,
      req.ip,
      userAgent,
    );
  }

  @Post(':contractId/caretaker-accept')
  caretakerAccept(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
  ) {
    return this.service.caretakerAcceptContract(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  @Post(':contractId/generate-sessions')
  generateSessions(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
  ) {
    return this.service.generateRollingSessionsForParticipant(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  @Post(
    ':contractId/sessions/:contractSessionId/confirm-coming',
  )
  confirmComing(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Param('contractSessionId')
    contractSessionId: string,
  ) {
    return this.service.confirmComing(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }

  @Post(
    ':contractId/sessions/:contractSessionId/cancel',
  )
  cancelDate(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Param('contractSessionId')
    contractSessionId: string,
    @Body()
    dto: CancelContractSessionDto,
  ) {
    return this.service.cancelContractSession(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
      dto,
    );
  }

  @Post(
    ':contractId/sessions/:contractSessionId/request-time-change',
  )
  requestTimeChange(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Param('contractSessionId')
    contractSessionId: string,
    @Body()
    dto: RequestContractTimeChangeDto,
  ) {
    return this.service.requestTimeChange(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
      dto,
    );
  }

  @Post(
    ':contractId/sessions/:contractSessionId/accept-time-change',
  )
  acceptTimeChange(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Param('contractSessionId')
    contractSessionId: string,
  ) {
    return this.service.acceptTimeChange(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }

  @Post(
    ':contractId/sessions/:contractSessionId/request-relief',
  )
  requestRelief(
    @Req()
    req: AuthenticatedRequest,
    @Param('contractId')
    contractId: string,
    @Param('contractSessionId')
    contractSessionId: string,
    @Body()
    dto: RequestReliefDto,
  ) {
    return this.service.requestRelief(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
      dto,
    );
  }
}
