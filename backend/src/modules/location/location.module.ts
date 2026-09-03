import { Module } from '@nestjs/common';

import { CaretakerTransportController } from './caretaker-transport.controller';
import { LocationController } from './location.controller';
import { LocationService } from './location.service';

@Module({
  controllers: [
    LocationController,
    CaretakerTransportController,
  ],
  providers: [
    LocationService,
  ],
  exports: [
    LocationService,
  ],
})
export class LocationModule {}
