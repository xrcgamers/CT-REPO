import { Module } from '@nestjs/common';

import { CaretakerAvailabilityController } from './caretaker-availability.controller';
import { CaretakerAvailabilityService } from './caretaker-availability.service';
import { CaretakerTransportController } from './caretaker-transport.controller';
import { LocationController } from './location.controller';
import { LocationService } from './location.service';

@Module({
  controllers: [
    LocationController,
    CaretakerTransportController,
    CaretakerAvailabilityController,
  ],
  providers: [
    LocationService,
    CaretakerAvailabilityService,
  ],
  exports: [
    LocationService,
    CaretakerAvailabilityService,
  ],
})
export class LocationModule {}
