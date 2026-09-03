import {
  Module,
} from '@nestjs/common';

import {
  ChatService,
} from './chat.service';
import {
  CommunicationsController,
} from './communications.controller';
import {
  DeviceService,
} from './device.service';
import {
  ExpoPushService,
} from './expo-push.service';
import {
  NotificationService,
} from './notification.service';

@Module({
  controllers: [
    CommunicationsController,
  ],
  providers: [
    ChatService,
    DeviceService,
    ExpoPushService,
    NotificationService,
  ],
  exports: [
    ChatService,
    NotificationService,
  ],
})
export class CommunicationsModule {}
