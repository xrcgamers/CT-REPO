import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import {
  Role,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from './guards/jwt-auth.guard';

import {
  ContactChangeService,
} from './contact-change.service';

import {
  StartContactChangeDto,
  VerifyContactChangeDto,
} from './dto/contact-change.dto';

interface AuthRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller(
  'auth/contact-change',
)
@UseGuards(
  JwtAuthGuard,
)
export class ContactChangeController {
  constructor(
    private readonly service:
      ContactChangeService,
  ) {}

  @Post('start')
  @HttpCode(HttpStatus.OK)
  start(
    @Req()
    req: AuthRequest,

    @Body()
    dto: StartContactChangeDto,
  ) {
    return this.service.start(
      req.user.id,
      req.user.role,
      dto,
    );
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  verify(
    @Req()
    req: AuthRequest,

    @Body()
    dto: VerifyContactChangeDto,
  ) {
    return this.service.verify(
      req.user.id,
      req.user.role,
      req.user.sessionId,
      dto,
    );
  }
}
