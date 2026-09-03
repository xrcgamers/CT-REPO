import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class CaretakerActivationMailerService {
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly config: ConfigService) {
    const host = this.config.get<string>('SMTP_HOST');
    const user = this.config.get<string>('SMTP_USER');
    const pass = this.config.get<string>('SMTP_PASS');
    const port = Number(this.config.get<string>('SMTP_PORT') ?? '587');
    const secure =
      (this.config.get<string>('SMTP_SECURE') ?? 'false').toLowerCase() ===
      'true';

    if (!host) {
  throw new Error(
    'SMTP_HOST is required for caretaker activation',
  );
}

this.transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  ...(user && pass
    ? {
        auth: {
          user,
          pass,
        },
      }
    : {}),
});
  }

  async sendActivation(
    to: string,
    code: string,
    publicCode: string,
  ) {
    const from =
  this.config.get<string>('SMTP_FROM') ??
  this.config.get<string>('SMTP_USER') ??
  'noreply@caretake.local';

    try {
      await this.transporter.sendMail({
        from,
        to,
        subject: 'Activate your Caretake caretaker account',
        text: [
          `Welcome to Caretake. Your caretaker number is ${publicCode}.`,
          `Your activation code is ${code}.`,
          'Use this code in the Caretake app to create your password.',
          'The code expires in 24 hours. Do not share it.',
        ].join('\n'),
      });
    } catch {
      throw new InternalServerErrorException(
        'Caretaker was registered, but the activation email could not be sent',
      );
    }
  }
}
