import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ClientLocationController } from './client-location.controller';
import { ClientLocationService } from './client-location.service';

@Module({
  imports: [ConfigModule],
  controllers: [ClientLocationController],
  providers: [ClientLocationService],
})
export class ClientLocationModule {}
