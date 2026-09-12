import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Role, ServiceType } from '@prisma/client';
import { PrismaService } from '../../database/prisma.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ActivityPolicyService } from './activity-policy.service';
import { CreateActivityTemplateDto, UpdateActivityTemplateDto } from './dto/admin-activity.dto';

@Controller('mobile/client/activity-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientActivityTemplatesController {
  constructor(private readonly policy: ActivityPolicyService) {}

  @Get()
  async list(@Query('serviceType') serviceType: ServiceType) {
    if (!Object.values(ServiceType).includes(serviceType)) return { success: true, data: [] };
    return { success: true, data: await this.policy.listActive(serviceType) };
  }
}

@Controller('staff/activity-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.SUPER_ADMIN)
export class AdminActivityTemplatesController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Query('serviceType') serviceType?: ServiceType) {
    return { success: true, data: await this.prisma.serviceActivityTemplate.findMany({
      where: serviceType ? { serviceType } : undefined,
      orderBy: [{ serviceType: 'asc' }, { sortOrder: 'asc' }, { title: 'asc' }],
    }) };
  }

  @Post()
  async create(@Body() dto: CreateActivityTemplateDto) {
    const data = await this.prisma.serviceActivityTemplate.create({
      data: { ...dto, title: dto.title.trim(), description: dto.description?.trim() },
    });
    return { success: true, data };
  }

  @Patch(':id')
  async update(@Param('id') id: string, @Body() dto: UpdateActivityTemplateDto) {
    const data = await this.prisma.serviceActivityTemplate.update({
      where: { id },
      data: {
        ...dto,
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.description !== undefined ? { description: dto.description.trim() || null } : {}),
      },
    });
    return { success: true, data };
  }
}
