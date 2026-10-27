import {
  Controller,
  Get,
  Param,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
  ServiceType,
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
  ClientWorkspaceDefinitionService,
} from './client-workspace-definition.service';

@Controller(
  'mobile/client/service-workspaces',
)
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
)
export class ClientWorkspaceDefinitionController {
  constructor(
    private readonly service:
      ClientWorkspaceDefinitionService,
  ) {}

  @Get(':serviceType')
  get(
    @Param('serviceType')
    serviceType: ServiceType,
  ) {
    return this.service.get(
      serviceType,
    );
  }
}
