// CARETAKE_HOME_CARE_QUANTITY_V1
// CARETAKE_NAV_PRICING_TEXTNODE_FIX_V1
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
  Roles,
} from '../auth/decorators/roles.decorator';
import {
  JwtAuthGuard,
} from '../auth/guards/jwt-auth.guard';
import {
  RolesGuard,
} from '../auth/guards/roles.guard';

import {
  BookingPriceQuoteDto,
} from './dto/booking-price-quote.dto';
import {
  parseContractPricingRules,
  PricingService,
} from './pricing.service';

import {
  ContractPriceQuoteDto,
} from './dto/contract-price-quote.dto';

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

    /*
     * This parser also provides backward compatibility for
     * active policies created before contractPricingRules
     * existed.
     */
    const contractPricingRules =
      parseContractPricingRules(
        policy.contractPricingRules,
      );

    return {
      success: true,

      data: {
        version:
          policy.version,

        currency:
          policy.currency,

        /*
         * Ordinary one-time booking pricing.
         */
        standardHourlyRate:
          policy.standardHourlyRate,

        minimumBookingMinutes:
          policy.minimumBookingMinutes,

        effectiveFrom:
          policy.effectiveFrom,

        effectiveUntil:
          policy.effectiveUntil,

        /*
         * Client-safe contract configuration.
         *
         * Internal commission, finance settlement rules,
         * Admin notes and transport-policy internals are
         * deliberately not exposed here.
         */
        contracts: {
          minimumDailyMinutes:
            policy.contractMinimumDailyMinutes,

          durations: {
            ONE_MONTH:
              contractPricingRules
                .durations
                .ONE_MONTH,

            TWO_MONTHS:
              contractPricingRules
                .durations
                .TWO_MONTHS,

            THREE_MONTHS:
              contractPricingRules
                .durations
                .THREE_MONTHS,
          },

          frequencies: {
            THREE_DAYS_WEEK: {
              enabled:
                contractPricingRules
                  .frequencies
                  .THREE_DAYS_WEEK,

              daysPerWeek:
                3,

              weeklyRate:
                policy.threeDayWeeklyRate,
            },

            FIVE_DAYS_WEEK: {
              enabled:
                contractPricingRules
                  .frequencies
                  .FIVE_DAYS_WEEK,

              daysPerWeek:
                5,

              weeklyRate:
                policy.fiveDayWeeklyRate,
            },
          },
        },
      },
    };
  }

  @Post('booking-quote')
  async getBookingQuote(
    @Body()
    dto:
      BookingPriceQuoteDto,
  ) {
    const quote =
      await this.pricingService
        .getBookingQuote({
          serviceType:
            dto.serviceType,
          durationMinutes:
            dto.durationMinutes,
          activityNames:
            dto.activityNames,
          activitySelections:
            dto.activitySelections,
          recipientCount:
            dto.recipientCount,
          bookingMode:
            dto.bookingMode,
          requestedStartAt:
            dto.requestedStartAt,
        });

    return {
      success: true,
      data:
        quote,
    };
  }

@Get('contract-options')
async getContractOptions() {
  const options =
    await this.pricingService
      .getActiveContractOptions();

  return {
    success: true,
    data:
      options,
  };
}

@Post('contract-quote')
async getContractQuote(
  @Body()
  dto:
    ContractPriceQuoteDto,
) {
  const quote =
    await this.pricingService
      .getContractPriceQuote(
        dto,
      );

  return {
    success: true,
    data:
      quote,
  };
}
}