import { ConfigModule } from '@nestjs/config';
import { DirectCaretakerController } from './direct-caretaker.controller';
import { DirectCaretakerService } from './direct-caretaker.service';
import {
  Module,
} from '@nestjs/common';

import {
  StaffAuthModule,
} from '../staff-auth/staff-auth.module';

import {
  PrivateStorageModule,
} from '../private-storage/private-storage.module';

import {
  CaretakerRegistrationController,
} from './caretaker-registration.controller';

import {
  CaretakerRegistrationService,
} from './caretaker-registration.service';

import {
  CaretakerProfilePhotoController,
} from './caretaker-profile-photo.controller';

import {
  CaretakerProfilePhotoService,
} from './caretaker-profile-photo.service';

import {
  CompanyAgreementController,
} from './company-agreement.controller';

import {
  CompanyAgreementService,
} from './company-agreement.service';

import {
  RecruitmentImportController,
} from './recruitment-import.controller';

import {
  RecruitmentImportService,
} from './recruitment-import.service';

import {
  CaretakerActivationMailerService,
} from './mail/caretaker-activation-mailer.service';

import {
  AgreementImportController,
} from './agreement-import.controller';

import {
  AgreementImportService,
} from './agreement-import.service';

@Module({
  imports: [
    ConfigModule,
    StaffAuthModule,
    PrivateStorageModule,
  ],

  controllers: [
    DirectCaretakerController,
    CaretakerRegistrationController,
    CaretakerProfilePhotoController,
    RecruitmentImportController,
    CompanyAgreementController,
    AgreementImportController,
  ],

  providers: [
    DirectCaretakerService,
    CaretakerRegistrationService,
    CaretakerProfilePhotoService,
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
