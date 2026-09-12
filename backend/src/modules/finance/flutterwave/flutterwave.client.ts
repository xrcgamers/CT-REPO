import {
  BadGatewayException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  FLUTTERWAVE_API_BASE_URL,
} from './flutterwave.constants';
import {
  FlutterwaveHostedPaymentResponse,
  FlutterwaveVerificationResponse,
} from './flutterwave.types';

@Injectable()
export class FlutterwaveClient {
  constructor(
    private readonly config:
      ConfigService,
  ) {}

  async createHostedPayment(input: {
    txRef: string;
    amount: number;
    currency: string;
    customer: {
      email: string;
      name: string;
      phoneNumber?: string;
    };
    transactionPublicCode: string;
  }) {
    const secretKey =
      this.getRequiredSecretKey();

    const redirectUrl =
      this.config.get<string>(
        'FLUTTERWAVE_REDIRECT_URL',
      );

    if (!redirectUrl) {
      throw new InternalServerErrorException(
        'FLUTTERWAVE_REDIRECT_URL is not configured',
      );
    }

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/payments`,
        {
          method: 'POST',
          headers: {
            Authorization:
              `Bearer ${secretKey}`,
            'Content-Type':
              'application/json',
          },
          body: JSON.stringify({
            tx_ref:
              input.txRef,
            amount:
              input.amount,
            currency:
              input.currency,
            redirect_url:
              redirectUrl,
            payment_options:
              input.currency === 'UGX'
                ? 'mobilemoneyuganda'
                : undefined,
            customer: {
              email:
                input.customer.email,
              name:
                input.customer.name,
              phone_number:
                input.customer.phoneNumber,
            },
            customizations: {
              title:
                'Caretake Commission Payment',
              description:
                `Commission settlement ${input.transactionPublicCode}`,
            },
            configurations: {
              session_duration: 30,
              max_retry_attempt: 5,
            },
            meta: {
              caretake_transaction_code:
                input.transactionPublicCode,
              payment_purpose:
                'CARETAKER_COMMISSION',
            },
          }),
        },
      );

    const payload =
      await this.parseJson<FlutterwaveHostedPaymentResponse>(
        response,
      );

    if (
      !response.ok ||
      payload.status !== 'success' ||
      !payload.data?.link
    ) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave did not create a payment link',
      );
    }

    return {
      checkoutUrl:
        payload.data.link,
      providerPayload:
        payload,
    };
  }

  async verifyTransaction(
    providerTransactionId:
      string,
  ) {
    const secretKey =
      this.getRequiredSecretKey();

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/transactions/${encodeURIComponent(
          providerTransactionId,
        )}/verify`,
        {
          method: 'GET',
          headers: {
            Authorization:
              `Bearer ${secretKey}`,
            Accept:
              'application/json',
          },
        },
      );

    const payload =
      await this.parseJson<FlutterwaveVerificationResponse>(
        response,
      );

    if (!response.ok) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave transaction verification failed',
      );
    }

    return payload;
  }

  private getRequiredSecretKey() {
    const secretKey =
      this.config.get<string>(
        'FLUTTERWAVE_SECRET_KEY',
      );

    if (!secretKey) {
      throw new InternalServerErrorException(
        'FLUTTERWAVE_SECRET_KEY is not configured',
      );
    }

    return secretKey;
  }

  private async parseJson<T>(
    response: Response,
  ): Promise<T> {
    try {
      return (
        await response.json()
      ) as T;
    } catch {
      throw new BadGatewayException(
        'Flutterwave returned an invalid response',
      );
    }
  }
}
