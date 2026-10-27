import {
  Body,
  Controller,
  Delete,
  Get,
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
  ServiceDefinitionAdminService,
} from './service-definition-admin.service';

interface StaffRequest {
  user: {
    id: string;
  };
}

@Controller('staff/service-definitions')
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
@StaffPermissions(
  StaffPermission.PRICING_MANAGE,
)
export class ServiceDefinitionAdminController {
  constructor(
    private readonly service:
      ServiceDefinitionAdminService,
  ) {}

  @Get()
  list() {
    return this.service.list();
  }

  @Get(':definitionId')
  detail(
    @Param('definitionId')
    definitionId: string,
  ) {
    return this.service.detail(
      definitionId,
    );
  }

  @Post()
  createDraft(
    @Req() req: StaffRequest,
    @Body() body: any,
  ) {
    return this.service.createDraft(
      req.user.id,
      body,
    );
  }

  @Patch(':definitionId')
  updateDefinition(
    @Param('definitionId')
    definitionId: string,
    @Body() body: any,
  ) {
    return this.service.updateDefinition(
      definitionId,
      body,
    );
  }

  @Post(':definitionId/publish')
  publish(
    @Param('definitionId')
    definitionId: string,
  ) {
    return this.service.publish(
      definitionId,
    );
  }

  @Post(':definitionId/categories')
  addCategory(
    @Param('definitionId')
    definitionId: string,
    @Body() body: any,
  ) {
    return this.service.addCategory(
      definitionId,
      body,
    );
  }

  @Patch(
    ':definitionId/categories/:categoryId',
  )
  updateCategory(
    @Param('definitionId')
    definitionId: string,
    @Param('categoryId')
    categoryId: string,
    @Body() body: any,
  ) {
    return this.service.updateCategory(
      definitionId,
      categoryId,
      body,
    );
  }

  @Delete(
    ':definitionId/categories/:categoryId',
  )
  removeCategory(
    @Param('definitionId')
    definitionId: string,
    @Param('categoryId')
    categoryId: string,
  ) {
    return this.service.removeCategory(
      definitionId,
      categoryId,
    );
  }

  @Post(
    ':definitionId/categories/:categoryId/items',
  )
  addItem(
    @Param('definitionId')
    definitionId: string,
    @Param('categoryId')
    categoryId: string,
    @Body() body: any,
  ) {
    return this.service.addItem(
      definitionId,
      categoryId,
      body,
    );
  }

  @Patch(
    ':definitionId/items/:itemId',
  )
  updateItem(
    @Param('definitionId')
    definitionId: string,
    @Param('itemId')
    itemId: string,
    @Body() body: any,
  ) {
    return this.service.updateItem(
      definitionId,
      itemId,
      body,
    );
  }

  @Delete(
    ':definitionId/items/:itemId',
  )
  removeItem(
    @Param('definitionId')
    definitionId: string,
    @Param('itemId')
    itemId: string,
  ) {
    return this.service.removeItem(
      definitionId,
      itemId,
    );
  }

  @Post(
    ':definitionId/items/:itemId/questions',
  )
  addQuestion(
    @Param('definitionId')
    definitionId: string,
    @Param('itemId')
    itemId: string,
    @Body() body: any,
  ) {
    return this.service.addQuestion(
      definitionId,
      itemId,
      body,
    );
  }

  @Delete(
    ':definitionId/questions/:questionId',
  )
  removeQuestion(
    @Param('definitionId')
    definitionId: string,
    @Param('questionId')
    questionId: string,
  ) {
    return this.service.removeQuestion(
      definitionId,
      questionId,
    );
  }

  @Post(
    ':definitionId/questions/:questionId/options',
  )
  addOption(
    @Param('definitionId')
    definitionId: string,
    @Param('questionId')
    questionId: string,
    @Body() body: any,
  ) {
    return this.service.addOption(
      definitionId,
      questionId,
      body,
    );
  }

  @Delete(
    ':definitionId/options/:optionId',
  )
  removeOption(
    @Param('definitionId')
    definitionId: string,
    @Param('optionId')
    optionId: string,
  ) {
    return this.service.removeOption(
      definitionId,
      optionId,
    );
  }

  @Post(
    ':definitionId/recipient-fields',
  )
  addRecipientAttribute(
    @Param('definitionId')
    definitionId: string,
    @Body() body: any,
  ) {
    return this.service.addRecipientAttribute(
      definitionId,
      body,
    );
  }

  @Delete(
    ':definitionId/recipient-fields/:attributeId',
  )
  deactivateRecipientAttribute(
    @Param('definitionId')
    definitionId: string,
    @Param('attributeId')
    attributeId: string,
  ) {
    return this.service.deactivateRecipientAttribute(
      definitionId,
      attributeId,
    );
  }
}
