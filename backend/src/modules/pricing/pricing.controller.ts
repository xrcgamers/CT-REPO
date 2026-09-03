import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  Role,
} from '@prisma/client';

import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  Roles,
} from '../auth/decorators/roles.decorator';
import {
  RolesGuard,
} from '../auth/guards/roles.guard';

import {
  BookingPriceQuoteDto,
} from './dto/booking-price-quote.dto';
import {
  PricingService,
} from './pricing.service';

@Controller('mobile/pricing')
@UseGuards(
  JwtAuthGuard,
  RolesGuard,
)
@Roles(
  Role.CLIENT,
)
export class PricingController {
  constructor(
    private readonly pricingService:
      PricingService,
  ) {}

  @Get('active')
  async getActivePolicy() {
    const policy =
      await this.pricingService
        .getActivePolicy();

    return {
      success: true,
      data: {
        version:
          policy.version,
        currency:
          policy.currency,
        standardHourlyRate:
          policy.standardHourlyRate,
        minimumBookingMinutes:
          policy.minimumBookingMinutes,
        effectiveFrom:
          policy.effectiveFrom,
        effectiveUntil:
          policy.effectiveUntil,
      },
    };
  }

  @Post('booking-quote')
  async getBookingQuote(
    @Body()
    dto: BookingPriceQuoteDto,
  ) {
    const quote =
      await this.pricingService
        .getHourlyBookingQuote(
          dto.durationMinutes,
        );

    return {
      success: true,
      data: quote,
    };
  }
}
