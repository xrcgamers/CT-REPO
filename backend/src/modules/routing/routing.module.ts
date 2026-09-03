import { Module } from '@nestjs/common';

import { ConfigModule } from '@nestjs/config';

import { GoogleRoutesService } from './google-routes.service';
import { RoutingService } from './routing.service';

@Module({
  imports: [
    ConfigModule,
  ],
  providers: [
    GoogleRoutesService,
    RoutingService,
  ],
  exports: [
    RoutingService,
  ],
})
export class RoutingModule {}
