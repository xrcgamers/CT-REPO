import {
  Body,
  Controller,
  Get,
  Headers,
  Ip,
  Param,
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
  CaretakerProfilePhotoService,
} from './caretaker-profile-photo.service';

import {
  CompleteCaretakerProfilePhotoUploadDto,
  RequestCaretakerProfilePhotoUploadDto,
} from './dto/caretaker-profile-photo.dto';

interface StaffRequest {
  user: {
    id: string;
    sessionId: string;
  };
}

@Controller()
@UseGuards(
  JwtAuthGuard,
  StaffPermissionsGuard,
)
@StaffPermissions(
  StaffPermission.CT_EDIT,
)
export class CaretakerProfilePhotoController {
  constructor(
    private readonly service:
      CaretakerProfilePhotoService,
  ) {}

  @Get(
    'staff/caretakers/:caretakerId/profile-photo',
  )
  get(
    @Param('caretakerId')
    caretakerId: string,
  ) {
    return this.service.get(caretakerId);
  }

  @Post(
    'staff/caretakers/:caretakerId/profile-photo/upload-url',
  )
  requestUpload(
    @Req() req: StaffRequest,
    @Param('caretakerId')
    caretakerId: string,
    @Body()
    dto: RequestCaretakerProfilePhotoUploadDto,
    @Ip() ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.requestUpload(
      req.user.id,
      caretakerId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(
    'staff/caretakers/:caretakerId/profile-photo/complete',
  )
  complete(
    @Req() req: StaffRequest,
    @Param('caretakerId')
    caretakerId: string,
    @Body()
    dto: CompleteCaretakerProfilePhotoUploadDto,
    @Ip() ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.completeUpload(
      req.user.id,
      caretakerId,
      dto,
      {
        ipAddress,
        userAgent,
      },
    );
  }

  @Post(
    'staff/caretakers/:caretakerId/profile-photo/remove',
  )
  remove(
    @Req() req: StaffRequest,
    @Param('caretakerId')
    caretakerId: string,
    @Ip() ipAddress: string,
    @Headers('user-agent')
    userAgent?: string,
  ) {
    return this.service.remove(
      req.user.id,
      caretakerId,
      {
        ipAddress,
        userAgent,
      },
    );
  }
}
