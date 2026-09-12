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
  StartClientRegistrationDto,
  VerifyClientRegistrationDto,
  StartPasswordRecoveryDto,
  VerifyPasswordRecoveryDto,
  ResetPasswordDto,
  VerifySecurityCodeDto,
  ChangePasswordDto,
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


  @Post('client-registration/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Start client registration and send mandatory phone OTP',
  })
  startClientRegistration(
    @Body() dto: StartClientRegistrationDto,
  ) {
    return this.authService.startClientRegistration(dto);
  }

  @Post('client-registration/verify')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Verify phone OTP, create the client account, and issue a session',
  })
  verifyClientRegistration(
    @Body() dto: VerifyClientRegistrationDto,
  ) {
    return this.authService.verifyClientRegistration(dto);
  }


  @Post('password-recovery/start')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send a password recovery code by SMS' })
  startPasswordRecovery(@Body() dto: StartPasswordRecoveryDto) {
    return this.authService.startPasswordRecovery(dto);
  }

  @Post('password-recovery/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify recovery code and issue a single-use reset authorization' })
  verifyPasswordRecovery(@Body() dto: VerifyPasswordRecoveryDto) {
    return this.authService.verifyPasswordRecovery(dto);
  }

  @Post('password-recovery/reset')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password and revoke every existing session' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post('password-change/send-code')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send authenticated password-change code to verified phone' })
  sendPasswordChangeCode(@Request() req: any) {
    return this.authService.sendPasswordChangeCode(req.user.id);
  }

  @Post('password-change/verify-code')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify password-change code and issue single-use authorization' })
  verifyPasswordChangeCode(@Request() req: any, @Body() dto: VerifySecurityCodeDto) {
    return this.authService.verifyPasswordChangeCode(req.user.id, dto.code);
  }

  @Post('password-change/complete')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change password, revoke other sessions, keep current session' })
  changePassword(
    @Request() req: { user: { id: string; sessionId: string } },
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(req.user.id, req.user.sessionId, dto);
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
