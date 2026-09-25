import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import twilio, { Twilio } from 'twilio';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);
  private client: Twilio | null = null;

  constructor(private readonly configService: ConfigService) {}

  async sendSms(to: string, message: string): Promise<void> {
    const destination = this.normalizeDestination(to);
    const client = this.getClient();

    const messagingServiceSid =
      this.configService.get<string>('TWILIO_MESSAGING_SERVICE_SID')?.trim();
    const from =
      this.configService.get<string>('TWILIO_SMS_FROM')?.trim();

    if (!messagingServiceSid && !from) {
      this.logger.error(
        'SMS delivery is not configured: set TWILIO_MESSAGING_SERVICE_SID or TWILIO_SMS_FROM.',
      );
      throw new ServiceUnavailableException({
        code: 'SMS_NOT_CONFIGURED',
        message: 'SMS delivery is temporarily unavailable.',
      });
    }

    try {
      const sent = await client.messages.create({
        to: destination,
        body: message,
        ...(messagingServiceSid
          ? { messagingServiceSid }
          : { from: from as string }),
      });

      // Never log the SMS body: OTP/security codes may be present.
      this.logger.log(
        `SMS accepted by provider for ${this.maskPhone(destination)} (sid=${sent.sid}, status=${sent.status}).`,
      );
    } catch (error) {
      const providerCode =
        typeof (error as { code?: unknown })?.code === 'number'
          ? String((error as { code: number }).code)
          : 'unknown';

      this.logger.error(
        `SMS provider rejected delivery to ${this.maskPhone(destination)} (code=${providerCode}).`,
      );

      throw new ServiceUnavailableException({
        code: 'SMS_DELIVERY_FAILED',
        message:
          'We could not send the security code right now. Please try again shortly.',
      });
    }
  }

  private getClient(): Twilio {
    if (this.client) return this.client;

    const accountSid =
      this.configService.get<string>('TWILIO_ACCOUNT_SID')?.trim();
    const apiKey =
      this.configService.get<string>('TWILIO_API_KEY')?.trim();
    const apiSecret =
      this.configService.get<string>('TWILIO_API_SECRET')?.trim();
    const authToken =
      this.configService.get<string>('TWILIO_AUTH_TOKEN')?.trim();

    if (!accountSid) {
      throw new ServiceUnavailableException({
        code: 'SMS_NOT_CONFIGURED',
        message: 'SMS delivery is temporarily unavailable.',
      });
    }

    if (apiKey && apiSecret) {
      this.client = twilio(apiKey, apiSecret, { accountSid });
      return this.client;
    }

    if (authToken) {
      this.client = twilio(accountSid, authToken);
      return this.client;
    }

    throw new ServiceUnavailableException({
      code: 'SMS_NOT_CONFIGURED',
      message: 'SMS delivery is temporarily unavailable.',
    });
  }

  private normalizeDestination(value: string): string {
    const compact = value.trim().replace(/[\s()-]/g, '');

    if (/^\+256\d{9}$/.test(compact)) return compact;
    if (/^256\d{9}$/.test(compact)) return `+${compact}`;
    if (/^0\d{9}$/.test(compact)) return `+256${compact.slice(1)}`;

    // Existing non-Ugandan E.164 values remain valid for provider delivery.
    if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;

    throw new ServiceUnavailableException({
      code: 'SMS_DESTINATION_INVALID',
      message: 'The phone number is not valid for SMS delivery.',
    });
  }

  private maskPhone(value: string): string {
    if (value.length <= 6) return '***';
    return `${value.slice(0, 4)}***${value.slice(-3)}`;
  }
}
