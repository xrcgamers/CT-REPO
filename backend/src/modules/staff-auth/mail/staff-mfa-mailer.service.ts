import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class StaffMfaMailerService {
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
    'SMTP_HOST is required for staff MFA',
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

  async sendCode(to: string, code: string) {
    const from =
  this.config.get<string>('SMTP_FROM') ??
  this.config.get<string>('SMTP_USER') ??
  'noreply@caretake.local';

    try {
      await this.transporter.sendMail({
        from,
        to,
        subject: 'Caretake staff verification code',
        text: `Your Caretake staff verification code is ${code}. It expires in 10 minutes. Do not share this code.`,
      });
    } catch {
      throw new InternalServerErrorException(
        'Unable to send staff verification code',
      );
    }
  }

  async sendStaffInvite(
  to: string,
  code: string,
  role: 'MANAGER' | 'ADMIN',
) {
  const from =
    this.config.get<string>('SMTP_FROM') ??
    this.config.get<string>('SMTP_USER') ??
    'noreply@caretake.local';

  const staffWebUrl =
    this.config.get<string>('STAFF_WEB_URL') ??
    'http://localhost:3001';

  const activationUrl =
    `${staffWebUrl}/activate-staff` +
    `?email=${encodeURIComponent(to)}` +
    `&code=${encodeURIComponent(code)}`;

  try {
    await this.transporter.sendMail({
      from,
      to,
      subject: 'Activate your Caretake staff account',
      text: [
        `You have been invited to Caretake as ${role}.`,
        '',
        `Activation code: ${code}`,
        '',
        `Activate your account: ${activationUrl}`,
        '',
        'This invitation is single-use.',
        'If you were not expecting this invitation, do not use it.',
      ].join('\n'),
    });
  } catch {
    throw new InternalServerErrorException(
      'Unable to send staff invitation',
    );
  }
}
}
