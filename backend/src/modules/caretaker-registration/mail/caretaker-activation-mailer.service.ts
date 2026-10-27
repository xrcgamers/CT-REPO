import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

import * as nodemailer from 'nodemailer';

@Injectable()
export class CaretakerActivationMailerService {
  private readonly logger =
    new Logger(
      CaretakerActivationMailerService.name,
    );

  constructor(
    private readonly config:
      ConfigService,
  ) {}

  async sendActivation(
    to: string,
    code: string,
    publicCode: string,
  ): Promise<void> {
    const host =
      this.config.get<string>(
        'SMTP_HOST',
      )?.trim();

    const user =
      this.config.get<string>(
        'SMTP_USER',
      )?.trim();

    const pass =
      this.config.get<string>(
        'SMTP_PASS',
      );

    if (
      !host ||
      !user ||
      !pass
    ) {
      throw new ServiceUnavailableException({
        code:
          'ACTIVATION_EMAIL_NOT_CONFIGURED',
        message:
          'Caretaker activation email delivery is not configured.',
      });
    }

    const port =
      Number(
        this.config.get<string>(
          'SMTP_PORT',
        ) ?? '587',
      );

    const secure =
      this.config.get<string>(
        'SMTP_SECURE',
      ) === 'true' ||
      port === 465;

    const transporter =
      nodemailer.createTransport({
        host,
        port,
        secure,
        auth: {
          user,
          pass,
        },
      });

    const from =
      this.config.get<string>(
        'SMTP_FROM',
      ) ??
      'noreply@caretake.com';

    const subject =
      'Activate your CareTake caretaker account';

    const html =
      `<div style="font-family:Arial,sans-serif;max-width:620px;margin:0 auto;padding:24px">
        <h1>Welcome to CareTake</h1>
        <p>Your caretaker profile has been approved by CareTake staff.</p>
        <p><strong>Caretaker code:</strong> ${publicCode}</p>
        <p>Your one-time activation code is:</p>
        <div style="font-size:34px;font-weight:700;letter-spacing:8px;padding:18px 0">${code}</div>
        <p>Open the CareTake app, choose <strong>Activate a Caretaker account</strong>, enter your caretaker code and one-time code, then create your password.</p>
        <p>This activation code expires after 24 hours and can only be used once.</p>
      </div>`;

    try {
      await transporter.sendMail({
        from,
        to,
        subject,
        html,
      });

      this.logger.log(
        `Caretaker activation email accepted for ${this.maskEmail(to)}`,
      );
    } catch (error) {
      this.logger.error(
        `Caretaker activation email failed for ${this.maskEmail(to)}`,
      );

      throw new ServiceUnavailableException({
        code:
          'ACTIVATION_EMAIL_DELIVERY_FAILED',
        message:
          'The activation email could not be delivered. Please try again.',
      });
    } finally {
      transporter.close();
    }
  }

  private maskEmail(
    value: string,
  ) {
    const [
      local,
      domain,
    ] =
      value.split('@');

    if (
      !local ||
      !domain
    ) {
      return '***';
    }

    return `${local.slice(0, 2)}***@${domain}`;
  }
}
