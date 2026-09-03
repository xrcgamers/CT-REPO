import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AuthService } from './auth.service';
import {
  LoginDto,
  RefreshTokenDto,
  RegisterDto,
} from './dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { VerifyPhoneDto } from './dto/verify-phone.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
  ) {}

  @Post('register')
  @ApiOperation({
    summary: 'Register a new client account',
  })
  @ApiResponse({
    status: 201,
    description: 'Registration successful',
  })
  register(
    @Body() registerDto: RegisterDto,
  ) {
    return this.authService.register(registerDto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Login using email or phone',
  })
  login(
    @Body() loginDto: LoginDto,
  ) {
    return this.authService.login(loginDto);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Rotate refresh token',
  })
  refresh(
    @Body() dto: RefreshTokenDto,
  ) {
    return this.authService.refreshToken(dto);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  logout(
    @Request()
    req: {
      user: {
        id: string;
        sessionId: string;
      };
    },
  ) {
    return this.authService.logout(
      req.user.id,
      req.user.sessionId,
    );
  }

  @Post('logout-all')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Logout from all devices',
  })
  logoutAll(
    @Request() req: any,
  ) {
    return this.authService.logoutAll(
      req.user.id,
    );
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get authenticated user',
  })
  getProfile(
    @Request() req: any,
  ) {
    return this.authService.getProfile(
      req.user.id,
    );
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Update authenticated user profile',
  })
  updateProfile(
    @Request() req: any,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.authService.updateProfile(
      req.user.id,
      dto,
    );
  }

  @Post('phone-verification/send')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Send a verification code to the authenticated user phone',
  })
  sendPhoneVerification(
    @Request() req: any,
  ) {
    return this.authService.sendPhoneVerification(
      req.user.id,
    );
  }

  @Post('phone-verification/verify')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Verify the authenticated user phone with a 6-digit code',
  })
  verifyPhone(
    @Request() req: any,
    @Body() dto: VerifyPhoneDto,
  ) {
    return this.authService.verifyPhone(
      req.user.id,
      dto.code,
    );
  }
}
