import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private configService: ConfigService) {}

  async sendSms(to: string, message: string): Promise<void> {
    this.logger.log(`SMS would be sent to ${to}: ${message}`);
    // Implement actual SMS sending later
  }
}