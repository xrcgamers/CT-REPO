import { Module } from '@nestjs/common';
import { CareCircleModule } from '../care-circle/care-circle.module';
import { ClientController } from './client.controller';
import { ClientService } from './client.service';

@Module({
  imports: [CareCircleModule],
  controllers: [ClientController],
  providers: [ClientService],
  exports: [ClientService],
})
export class ClientModule {}