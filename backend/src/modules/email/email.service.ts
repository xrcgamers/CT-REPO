import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import { Transporter } from 'nodemailer';

@Injectable()
export class EmailService {
  private transporter: Transporter;
  private readonly logger = new Logger(EmailService.name);

  constructor(private configService: ConfigService) {
    const host = this.configService.get('SMTP_HOST');
    const user = this.configService.get('SMTP_USER');

    if (host && user) {
      this.transporter = nodemailer.createTransport({
        host: host,
        port: this.configService.get('SMTP_PORT', 587),
        secure: false,
        auth: {
          user: user,
          pass: this.configService.get('SMTP_PASS'),
        },
      });
    } else {
      this.logger.warn('SMTP not configured. Email service will be disabled.');
    }
  }

  isConfigured(): boolean {
    return Boolean(
      this.transporter,
    );
  }

  async sendWelcomeEmail(to: string, name: string, tempPassword?: string): Promise<void> {
    if (!this.transporter) {
      this.logger.warn('Email service disabled. Skipping welcome email.');
      return;
    }

    const subject = 'Welcome to Caretake!';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #010310; color: #FFFFFF;">
        <div style="text-align: center; padding: 20px;">
          <h1 style="color: #23A9BD;">Welcome to Caretake!</h1>
        </div>
        <div style="background-color: #07191E; padding: 30px; border-radius: 12px;">
          <p style="font-size: 16px;">Hi ${name},</p>
          <p style="font-size: 16px;">Your account has been created successfully.</p>
          ${tempPassword ? `
            <p style="font-size: 16px;">Your temporary password is: <strong style="color: #23A9BD;">${tempPassword}</strong></p>
            <p style="font-size: 14px; color: #9BA3B4;">Please change your password after first login.</p>
          ` : ''}
          <div style="text-align: center; margin-top: 30px;">
            <a href="#" style="background-color: #23A9BD; color: #FFFFFF; padding: 12px 30px; text-decoration: none; border-radius: 8px; font-weight: 600;">Get Started</a>
          </div>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 12px; color: #4A5266;">
          <p>&copy; ${new Date().getFullYear()} Caretake. All rights reserved.</p>
        </div>
      </div>
    `;

    await this.sendEmail(to, subject, html);
  }

  async sendOTPEmail(to: string, otp: string, type: string): Promise<void> {
    if (!this.transporter) {
      this.logger.error(
        'Email OTP requested while SMTP is unavailable.',
      );

      throw new ServiceUnavailableException(
        'Email verification is temporarily unavailable. Please try again later.',
      );
    }

    const subject = `Your ${type} Verification Code`;
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #010310; color: #FFFFFF;">
        <div style="text-align: center; padding: 20px;">
          <h1 style="color: #23A9BD;">Verification Code</h1>
        </div>
        <div style="background-color: #07191E; padding: 30px; border-radius: 12px; text-align: center;">
          <p style="font-size: 16px;">Your ${type} verification code is:</p>
          <div style="font-size: 36px; font-weight: 700; color: #23A9BD; letter-spacing: 8px; padding: 20px; background-color: #010310; border-radius: 8px; margin: 20px 0;">
            ${otp}
          </div>
          <p style="font-size: 14px; color: #9BA3B4;">This code will expire in 15 minutes.</p>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 12px; color: #4A5266;">
          <p>&copy; ${new Date().getFullYear()} Caretake. All rights reserved.</p>
        </div>
      </div>
    `;

    await this.sendEmail(to, subject, html);
  }

  async sendAssignmentNotification(to: string, assignmentDetails: any): Promise<void> {
    if (!this.transporter) {
      this.logger.warn('Email service disabled. Skipping assignment notification.');
      return;
    }

    const subject = 'New Assignment Notification';
    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #010310; color: #FFFFFF;">
        <div style="text-align: center; padding: 20px;">
          <h1 style="color: #23A9BD;">New Assignment</h1>
        </div>
        <div style="background-color: #07191E; padding: 30px; border-radius: 12px;">
          <p style="font-size: 16px;">You have been assigned a new job:</p>
          <div style="background-color: #010310; padding: 15px; border-radius: 8px; margin: 15px 0;">
            <p><strong>Client:</strong> ${assignmentDetails.clientName}</p>
            <p><strong>Service:</strong> ${assignmentDetails.serviceType}</p>
            <p><strong>Date:</strong> ${assignmentDetails.date}</p>
            <p><strong>Time:</strong> ${assignmentDetails.time}</p>
            <p><strong>Location:</strong> ${assignmentDetails.location}</p>
          </div>
          <div style="text-align: center; margin-top: 20px;">
            <a href="#" style="background-color: #23A9BD; color: #FFFFFF; padding: 12px 30px; text-decoration: none; border-radius: 8px; font-weight: 600;">View Details</a>
          </div>
        </div>
        <div style="text-align: center; margin-top: 20px; font-size: 12px; color: #4A5266;">
          <p>&copy; ${new Date().getFullYear()} Caretake. All rights reserved.</p>
        </div>
      </div>
    `;

    await this.sendEmail(to, subject, html);
  }

  private async sendEmail(to: string, subject: string, html: string): Promise<void> {
    if (!this.transporter) {
      return;
    }

    try {
      await this.transporter.sendMail({
        from: this.configService.get('SMTP_FROM', 'noreply@caretake.com'),
        to,
        subject,
        html,
      });
      this.logger.log(`Email sent to ${to}`);
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}:`, error);
      throw error;
    }
  }
}