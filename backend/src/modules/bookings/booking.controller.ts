import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Role } from '@prisma/client';

import { BookingService } from './booking.service';
import { CreateBookingDto } from './dto/create-booking.dto';

import { MatchingService } from '../matching/matching.service';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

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
  
  @Post(':id/retry-matching')
async retryMatching(
  @Req() req: any,
  @Param('id') id: string,
) {
  return this.matchingService.retryClientMatching(
    req.user.id,
    id,
  );
}
}