import {
  Body,
  Controller,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  Role,
} from '@prisma/client';

import {
  Roles,
} from '../auth/decorators/roles.decorator';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';

import {
  RolesGuard,
} from '../auth/guards/roles.guard';

import {
  ContractOperationsService,
} from './contract-operations.service';

import {
  CancelContractSessionDto,
} from './dto/cancel-contract-session.dto';

import {
  RequestContractTimeChangeDto,
} from './dto/request-contract-time-change.dto';

import {
  RequestReliefDto,
} from './dto/request-relief.dto';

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
export class ContractOperationsController {
  constructor(
    private readonly service:
      ContractOperationsService,
  ) {}

  // ===========================================================================
  // PRIMARY CARETAKER MATCHING
  // ===========================================================================

  @Post(
    'mobile/contracts/:contractId/match-primary',
  )
  @Roles(
    Role.CLIENT,
  )
  matchPrimaryCaretaker(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,
  ) {
    return this.service.matchPrimaryCaretaker(
      req.user.id,
      req.user.role,
      contractId,
    );
  }

  // ===========================================================================
  // CARETAKER CONTRACT RESPONSE
  // ===========================================================================

  /*
   * The selected primary caretaker accepts the recurring
   * contract assignment.
   *
   * ContractOperationsService remains the authority for:
   *
   * - caretaker ownership validation;
   * - contract status validation;
   * - exact schedule-conflict checks;
   * - caretaker acceptance;
   * - activation;
   * - rolling occurrence generation.
   */
  @Post(
    'mobile/caretaker/contracts/:contractId/accept',
  )
  @Roles(
    Role.CARETAKER,
  )
  caretakerAcceptContract(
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

  /*
   * Declining rejects only this caretaker's proposed primary
   * assignment.
   *
   * It must NOT cancel the client's Contract.
   */
  @Post(
    'mobile/caretaker/contracts/:contractId/decline',
  )
  @Roles(
    Role.CARETAKER,
  )
  caretakerDeclineContract(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,

    @Body()
    body: {
      reason?: string;
    },
  ) {
    return this.service.caretakerDeclineContract(
      req.user.id,
      req.user.role,
      contractId,
      body.reason,
    );
  }

  // ===========================================================================
  // CLIENT OCCURRENCE CANCELLATION
  // ===========================================================================

  @Post(
    'mobile/contracts/:contractId/sessions/:contractSessionId/cancel',
  )
  @Roles(
    Role.CLIENT,
  )
  cancelContractSession(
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

  // ===========================================================================
  // TIME CHANGE
  // ===========================================================================

  /*
   * The client proposes a different time for one occurrence.
   *
   * The parent Contract and recurring ContractScheduleDay
   * remain unchanged.
   */
  @Post(
    'mobile/contracts/:contractId/sessions/:contractSessionId/request-time-change',
  )
  @Roles(
    Role.CLIENT,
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

  /*
   * Only a caretaker participating in the occurrence may
   * accept the client's proposed time.
   *
   * ContractOperationsService performs the authoritative
   * participant and schedule checks.
   */
  @Post(
    'mobile/contracts/:contractId/sessions/:contractSessionId/accept-time-change',
  )
  @Roles(
    Role.CARETAKER,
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
    'mobile/contracts/:contractId/sessions/:contractSessionId/decline-time-change',
  )
  @Roles(
    Role.CARETAKER,
  )
  declineTimeChange(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,

    @Param('contractSessionId')
    contractSessionId: string,

    @Body()
    body: {
      reason?: string;
    },
  ) {
    return this.service.declineTimeChange(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
      body.reason,
    );
  }

  // ===========================================================================
  // RELIEF
  // ===========================================================================

  /*
   * The currently assigned caretaker requests relief.
   *
   * Their ContractSession reservation remains authoritative
   * while relief is unresolved.
   */
  @Post(
    'mobile/contracts/:contractId/sessions/:contractSessionId/request-relief',
  )
  @Roles(
    Role.CARETAKER,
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

  /*
   * MVP1 allows either contract participant to trigger the
   * automatic relief search.
   *
   * The selected caretaker is only a proposal until the client
   * approves the replacement.
   */
  @Post(
    'mobile/contracts/:contractId/sessions/:contractSessionId/match-relief',
  )
  @Roles(
    Role.CLIENT,
    Role.CARETAKER,
  )
  matchReliefCaretaker(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,

    @Param('contractSessionId')
    contractSessionId: string,
  ) {
    return this.service.matchReliefCaretaker(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }

  /*
   * Client approval transfers the occurrence reservation from
   * the original caretaker to the proposed relief caretaker.
   */
  @Post(
    'mobile/contracts/:contractId/sessions/:contractSessionId/approve-relief',
  )
  @Roles(
    Role.CLIENT,
  )
  approveReliefCaretaker(
    @Req()
    req: AuthenticatedRequest,

    @Param('contractId')
    contractId: string,

    @Param('contractSessionId')
    contractSessionId: string,
  ) {
    return this.service.approveReliefCaretaker(
      req.user.id,
      req.user.role,
      contractId,
      contractSessionId,
    );
  }
}