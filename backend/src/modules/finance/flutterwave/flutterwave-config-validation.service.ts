// CARETAKE_FINANCE_MVP1_COMPLETION_V1
import {
  Injectable,
  InternalServerErrorException,
  Logger,
  OnModuleInit,
} from '@nestjs/common';

import {
  ConfigService,
} from '@nestjs/config';

@Injectable()
export class FlutterwaveConfigValidationService
  implements OnModuleInit {
  private readonly logger =
    new Logger(
      FlutterwaveConfigValidationService.name,
    );

  constructor(
    private readonly config:
      ConfigService,
  ) {}

  onModuleInit() {
    const nodeEnv =
      String(
        this.config.get(
          'NODE_ENV',
        ) ??
        '',
      )
        .trim()
        .toLowerCase();

    const production =
      nodeEnv ===
      'production';

    const executionEnabled =
      String(
        this.config.get(
          'FLUTTERWAVE_API_EXECUTION_ENABLED',
        ) ??
        '',
      )
        .trim()
        .toLowerCase() ===
      'true';

    if (!production) {
      return;
    }

    const required = [
      'FLUTTERWAVE_SECRET_KEY',
      'FLUTTERWAVE_SECRET_HASH',
      'FLUTTERWAVE_REDIRECT_URL',
    ];

    if (executionEnabled) {
      required.push(
        'FLUTTERWAVE_TRANSFER_CALLBACK_URL',
      );
    }

    const missing =
      required.filter(
        key =>
          !String(
            this.config.get(
              key,
            ) ??
            '',
          ).trim(),
      );

    if (missing.length) {
      throw new InternalServerErrorException({
        code:
          'FLUTTERWAVE_PRODUCTION_CONFIG_MISSING',

        message:
          `Missing required Flutterwave production configuration: ${missing.join(', ')}`,
      });
    }

    const callback =
      this.config.get<string>(
        'FLUTTERWAVE_TRANSFER_CALLBACK_URL',
      );

    if (
      executionEnabled &&
      callback &&
      !callback.startsWith(
        'https://',
      )
    ) {
      throw new InternalServerErrorException({
        code:
          'FLUTTERWAVE_TRANSFER_CALLBACK_NOT_HTTPS',

        message:
          'FLUTTERWAVE_TRANSFER_CALLBACK_URL must use HTTPS in production.',
      });
    }

    if (!executionEnabled) {
      this.logger.warn(
        'Flutterwave transfer execution is disabled in production.',
      );
    }
  }
}
