import { Module } from '@nestjs/common';

import { StaffAuthModule } from '../staff-auth/staff-auth.module';
import { PrivateStorageModule } from '../private-storage/private-storage.module';

import { CaretakerRegistrationController } from './caretaker-registration.controller';
import { CaretakerRegistrationService } from './caretaker-registration.service';

import { CompanyAgreementController } from './company-agreement.controller';
import { CompanyAgreementService } from './company-agreement.service';

import { RecruitmentImportController } from './recruitment-import.controller';
import { RecruitmentImportService } from './recruitment-import.service';

import { CaretakerActivationMailerService } from './mail/caretaker-activation-mailer.service';

import { AgreementImportController } from './agreement-import.controller';
import { AgreementImportService } from './agreement-import.service';

@Module({
  imports: [
    StaffAuthModule,
    PrivateStorageModule,
  ],

  controllers: [
  CaretakerRegistrationController,
  RecruitmentImportController,
  CompanyAgreementController,
  AgreementImportController,
],

  providers: [
  CaretakerRegistrationService,
  CaretakerActivationMailerService,
  RecruitmentImportService,
  CompanyAgreementService,
  AgreementImportService,
],

  exports: [
  CaretakerRegistrationService,
  RecruitmentImportService,
  CompanyAgreementService,
  AgreementImportService,
],
})
export class CaretakerRegistrationModule {}