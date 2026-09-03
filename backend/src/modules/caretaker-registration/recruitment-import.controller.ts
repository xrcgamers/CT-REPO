import {
  Controller,
  Get,
  Headers,
  Ip,
  Param,
  Post,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StaffPermission } from '@prisma/client';
import type { Response } from 'express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffPermissions } from '../staff-auth/decorators/staff-permissions.decorator';
import { StaffPermissionsGuard } from '../staff-auth/guards/staff-permissions.guard';
import { RecruitmentImportService } from './recruitment-import.service';

interface StaffRequest {
  user: {
    id: string;
    role: string;
    sessionId: string;
  };
}

@Controller('staff/recruitment-imports')
@UseGuards(JwtAuthGuard, StaffPermissionsGuard)
@StaffPermissions(StaffPermission.CT_REGISTER)
export class RecruitmentImportController {
  constructor(private readonly service: RecruitmentImportService) {}

  @Get('template')
  async downloadTemplate(@Res() res: Response) {
    const buffer = await this.service.buildTemplate();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="caretake-candidate-import-template.xlsx"',
    );
    res.send(buffer);
  }

  @Post('excel')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 5 * 1024 * 1024 },
    }),
  )
  uploadExcel(
    @Req() req: StaffRequest,
    @UploadedFile() file: Express.Multer.File,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.createExcelImport(req.user.id, file, {
      ipAddress,
      userAgent,
    });
  }

  @Get()
  listImports() {
    return this.service.listImports();
  }

  @Get(':batchId')
  getImport(@Param('batchId') batchId: string) {
    return this.service.getImport(batchId);
  }

  @Post(':batchId/confirm')
  confirmImport(
    @Req() req: StaffRequest,
    @Param('batchId') batchId: string,
    @Ip() ipAddress: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.service.confirmImport(req.user.id, batchId, {
      ipAddress,
      userAgent,
    });
  }
}
