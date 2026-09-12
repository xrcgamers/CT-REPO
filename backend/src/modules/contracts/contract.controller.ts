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
  CreateContractRequestDto,
} from './dto/create-contract-request.dto';

import {
  RequestContractAmendmentDto,
} from './dto/request-contract-amendment.dto';

import {
  ReviewContractDto,
} from './dto/review-contract.dto';

import {
  UpdateContractRequestDto,
} from './dto/update-contract-request.dto';

import {
  ContractService,
} from './contract.service';

type AuthReq = {
  user: {
    id: string;
    role: Role;
  };
};

@Controller()
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
export class ContractController {
  constructor(
    private readonly contracts:
      ContractService,
  ) {}

  // ===========================================================================
  // CLIENT
  // ===========================================================================

  @Post(
    'mobile/client/contracts',
  )
  @Roles(
    Role.CLIENT,
  )
  create(
    @Req()
    req: AuthReq,

    @Body()
    dto: CreateContractRequestDto,
  ) {
    return this.contracts.createClientRequest(
      req.user.id,
      dto,
    );
  }

  @Get(
    'mobile/client/contracts',
  )
  @Roles(
    Role.CLIENT,
  )
  mine(
    @Req()
    req: AuthReq,
  ) {
    return this.contracts.listClientContracts(
      req.user.id,
    );
  }

  @Get(
    'mobile/client/contracts/:id',
  )
  @Roles(
    Role.CLIENT,
  )
  detail(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,
  ) {
    return this.contracts.getClientContract(
      req.user.id,
      id,
    );
  }

  @Post(
    'mobile/client/contracts/:id/edit',
  )
  @Roles(
    Role.CLIENT,
  )
  editPending(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: UpdateContractRequestDto,
  ) {
    return this.contracts.editPendingRequest(
      req.user.id,
      id,
      dto,
    );
  }

  @Post(
    'mobile/client/contracts/:id/amendments',
  )
  @Roles(
    Role.CLIENT,
  )
  requestAmendment(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: RequestContractAmendmentDto,
  ) {
    return this.contracts.requestAmendment(
      req.user.id,
      id,
      dto,
    );
  }

  @Post(
    'mobile/client/contracts/:id/cancel',
  )
  @Roles(
    Role.CLIENT,
  )
  cancel(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: ReviewContractDto,
  ) {
    return this.contracts.cancelContract(
      req.user.id,
      id,
      dto,
    );
  }

  // ===========================================================================
  // CARETAKER READ MODEL
  // ===========================================================================

  @Get(
    'mobile/caretaker/contracts',
  )
  @Roles(
    Role.CARETAKER,
  )
  caretakerContracts(
    @Req()
    req: AuthReq,
  ) {
    return this.contracts.listCaretakerContracts(
      req.user.id,
    );
  }

  @Get(
    'mobile/caretaker/contracts/:id',
  )
  @Roles(
    Role.CARETAKER,
  )
  caretakerContract(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,
  ) {
    return this.contracts.getCaretakerContract(
      req.user.id,
      id,
    );
  }

  // ===========================================================================
  // STAFF
  // ===========================================================================

  @Get(
    'staff/contracts/pending',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  pending() {
    return this.contracts.listPending();
  }

  @Get(
    'staff/contracts/relief-needed',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  reliefNeeded() {
    return this.contracts.listReliefNeeded();
  }

  @Get(
    'staff/contracts/amendments',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  amendments() {
    return this.contracts.listPendingAmendments();
  }

  @Post(
    'staff/contracts/amendments/:id/approve',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  approveAmendment(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: ReviewContractDto,
  ) {
    return this.contracts.approveAmendment(
      id,
      req.user.id,
      dto,
    );
  }

  @Post(
    'staff/contracts/amendments/:id/reject',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  rejectAmendment(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: ReviewContractDto,
  ) {
    return this.contracts.rejectAmendment(
      id,
      req.user.id,
      dto,
    );
  }

  @Post(
    'staff/contracts/:id/approve',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  approve(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: ReviewContractDto,
  ) {
    return this.contracts.approve(
      id,
      req.user.id,
      dto,
    );
  }

  @Post(
    'staff/contracts/:id/reject',
  )
  @Roles(
    Role.MANAGER,
    Role.ADMIN,
    Role.SUPER_ADMIN,
  )
  reject(
    @Req()
    req: AuthReq,

    @Param('id')
    id: string,

    @Body()
    dto: ReviewContractDto,
  ) {
    return this.contracts.reject(
      id,
      req.user.id,
      dto,
    );
  }
}