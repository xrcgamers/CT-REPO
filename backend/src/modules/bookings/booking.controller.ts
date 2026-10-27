// CARETAKE_CONFIRM_BOUNDARY_TRACE_V1
import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '@prisma/client';

import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { ScheduleInsteadDto } from './dto/schedule-instead.dto';
import { UpdateScheduledBookingDto } from './dto/update-scheduled-booking.dto';
import { CancelBookingDto } from './dto/cancel-booking.dto';

import { MatchingService } from '../matching/matching.service';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RateLimitGuard } from '../auth/guards/rate-limit.guard';

interface AuthenticatedRequest {
  user: {
    id: string;
    role: Role;
    sessionId: string;
  };
}

@Controller('mobile/bookings')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class BookingController {
  constructor(
    private readonly bookingService: BookingService,
    private readonly matchingService: MatchingService,
  ) {}

  @Post()
  createBooking(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateBookingDto,
  ) {
    return this.bookingService.createBooking(
      req.user.id,
      dto,
    );
  }

  @Get()
  listMyBookings(
    @Req() req: AuthenticatedRequest,
  ) {
    return this.bookingService.listMyBookings(
      req.user.id,
    );
  }

  /*
   * Client explicitly accepts the care + transport quote.
   *
   * Matching has already selected and temporarily reserved the CT,
   * but the CT has NOT been alerted yet.
   *
   * confirmClientQuote() verifies ownership and quote expiry,
   * freezes confirmation, creates the AssignmentAttempt and only
   * then makes the offer visible to the caretaker.
   */
  @Patch(':id/quote')
  requoteBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: CreateBookingDto,
  ) {
    return this.bookingService.requoteBooking(
      req.user.id,
      id,
      dto,
    );
  }

  @Post(':id/confirm')
  confirmBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.matchingService.confirmClientQuote(
      req.user.id,
      id,
    );
  }

  @Get(':id')
  getBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.bookingService.getBooking(
      req.user.id,
      id,
    );
  }
  
  @Get(':id/matching-status')
  getMatchingStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.matchingService.getClientMatchingStatus(
      req.user.id,
      id,
    );
  }

  @Post(':id/retry-matching')
async retryMatching(
  @Req() req: any,
  @Param('id') id: string,
) {
    console.log(
      '[confirm-trace][backend] confirm endpoint reached',
      {
        bookingId: id,
      },
    );
  return this.matchingService.retryClientMatching(
    req.user.id,
    id,
  );
}


  @Post(':id/cancel')
  cancelBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: CancelBookingDto,
  ) {
    return this.bookingService.cancelBooking(
      req.user.id,
      id,
      dto.reason,
    );
  }

  @Patch(':id/schedule')
  updateScheduledBooking(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: UpdateScheduledBookingDto,
  ) {
    return this.bookingService.updateScheduledBooking(
      req.user.id,
      id,
      dto,
    );
  }

  @Post(':id/schedule-instead')
  scheduleInstead(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ScheduleInsteadDto,
  ) {
    return this.bookingService.scheduleInstead(
      req.user.id,
      id,
      dto,
    );
  }

  @Get(':bookingId/caretaker-call')
  @Header('Cache-Control', 'no-store, private')
  @Header('Pragma', 'no-cache')
  @UseGuards(RateLimitGuard)
  getCaretakerCallAction(
    @Req() req: AuthenticatedRequest,
    @Param('bookingId') bookingId: string,
  ) {
    return this.bookingService.getCaretakerCallAction(
      req.user.id,
      bookingId,
    );
  }
}