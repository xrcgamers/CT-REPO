import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';

import { PrismaModule } from './database/prisma.module';

import { AuthModule } from './modules/auth/auth.module';
import { ClientModule } from './modules/client/client.module';
import { BookingModule } from './modules/bookings/booking.module';
import { LocationModule } from './modules/location/location.module';
import { ClientLocationModule } from './modules/client-location/client-location.module';
import { MatchingModule } from './modules/matching/matching.module';
import { SessionModule } from './modules/session/session.module';
import { ActivitiesModule } from './modules/activities/activities.module';

import { PricingModule } from './modules/pricing/pricing.module';
import { FinanceModule } from './modules/finance/finance.module';
import { FlutterwaveModule } from './modules/finance/flutterwave/flutterwave.module';

import { ContractModule } from './modules/contracts/contract.module';
import { CommunicationsModule } from './modules/communications/communications.module';
import { FeedbackSafetyModule } from './modules/feedback-safety/feedback-safety.module';

import { CaretakerRegistrationModule } from './modules/caretaker-registration/caretaker-registration.module';
import { CaretakerDocumentModule } from './modules/caretaker-documents/caretaker-document.module';

import { PrivateStorageModule } from './modules/private-storage/private-storage.module';
import { UploadModule } from './modules/upload/upload.module';

import { EmailModule } from './modules/email/email.module';
import { SmsModule } from './modules/sms/sms.module';

import { StaffAuthModule } from './modules/staff-auth/staff-auth.module';
import { StaffOperationsModule } from './modules/staff-operations/staff-operations.module';
import { StaffOverridesModule } from './modules/staff-overrides/staff-overrides.module';
import { StaffFinanceModule } from './modules/staff-finance/staff-finance.module';
import { StaffContractsModule } from './modules/staff-contracts/staff-contracts.module';
import { StaffManagementModule } from './modules/staff-management/staff-management.module';
import { SchedulingModule } from './modules/scheduling/scheduling.module';
import { CareCircleModule } from './modules/care-circle/care-circle.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      cache: true,
    }),

    BullModule.forRoot({
      connection: {
        host:
          process.env.REDIS_HOST ||
          '127.0.0.1',

        port:
          Number(
            process.env.REDIS_PORT,
          ) || 6379,

        password:
          process.env.REDIS_PASSWORD ||
          undefined,
      },
    }),

    PrismaModule,

    // Authentication
    AuthModule,

    // Mobile core
    ClientModule,
    BookingModule,
    LocationModule,
    ClientLocationModule,
    MatchingModule,
    SessionModule,
    ActivitiesModule,
    CareCircleModule,

    // Pricing and payments
    PricingModule,
    FinanceModule,
    FlutterwaveModule,

    // Contracts
    ContractModule,

    // Communication and safety
    CommunicationsModule,
    FeedbackSafetyModule,

    // Caretaker operations
    CaretakerRegistrationModule,
    CaretakerDocumentModule,

    // Storage / uploads
    PrivateStorageModule,
    UploadModule,

    // Communication infrastructure
    EmailModule,
    SmsModule,

    // Staff
    StaffAuthModule,
    StaffOperationsModule,
    StaffOverridesModule,
    StaffFinanceModule,
    StaffContractsModule,
    StaffManagementModule,
    SchedulingModule,
  ],
})
export class AppModule {}