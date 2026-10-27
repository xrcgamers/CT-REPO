// CARETAKE_FINANCE_MVP1_COMPLETION_V1
// CARETAKE_CONTRACT_UPFRONT_FUNDING_V1_1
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
  FlutterwaveBankBranchListResponse,
  FlutterwaveBankListResponse,
  FlutterwaveHostedPaymentResponse,
  FlutterwaveTransferListResponse,
  FlutterwaveTransferResponse,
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

    paymentPurpose?: string;
    title?: string;
    description?: string;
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
                ? 'card,mobilemoneyuganda'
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
                input.title ??
                'Caretake Commission Payment',

              description:
                input.description ??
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
                input.paymentPurpose ??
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

  async getBanks(
    country = 'UG',
  ) {
    const secretKey =
      this.getRequiredSecretKey();

    const query =
      new URLSearchParams({
        include_provider_type:
          '1',
      });

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/banks/${encodeURIComponent(
          country.toUpperCase(),
        )}?${query.toString()}`,
        {
          method:
            'GET',

          headers: {
            Authorization:
              `Bearer ${secretKey}`,

            Accept:
              'application/json',
          },
        },
      );

    const payload =
      await this.parseJson<
        FlutterwaveBankListResponse
      >(
        response,
      );

    if (
      !response.ok ||
      payload.status !==
        'success' ||
      !Array.isArray(
        payload.data,
      )
    ) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave bank lookup failed',
      );
    }

    return payload.data;
  }

  async getBankBranches(
    bankId:
      string | number,
  ) {
    const secretKey =
      this.getRequiredSecretKey();

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/banks/${encodeURIComponent(
          String(
            bankId,
          ),
        )}/branches`,
        {
          method:
            'GET',

          headers: {
            Authorization:
              `Bearer ${secretKey}`,

            Accept:
              'application/json',
          },
        },
      );

    const payload =
      await this.parseJson<
        FlutterwaveBankBranchListResponse
      >(
        response,
      );

    if (
      !response.ok ||
      payload.status !==
        'success' ||
      !Array.isArray(
        payload.data,
      )
    ) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave bank branch lookup failed',
      );
    }

    return payload.data;
  }

  async createTransfer(input: {
    accountBank: string;

    accountNumber: string;

    amount: number;

    currency: string;

    beneficiaryName: string;

    reference: string;

    narration: string;

    destinationBranchCode?:
      string;

    callbackUrl?:
      string;

    meta?:
      Record<
        string,
        unknown
      >;
  }) {
    /*
     * FLUTTERWAVE_TRANSFER_EXECUTION_GATE_V1
     *
     * Local/development execution remains fail-closed.
     */
    const transferExecutionEnabled =
      String(
        this.config.get(
          'FLUTTERWAVE_API_EXECUTION_ENABLED',
        ) ??
        '',
      )
        .trim()
        .toLowerCase() ===
      'true';

    if (
      !transferExecutionEnabled
    ) {
      throw new InternalServerErrorException({
        code:
          'FLUTTERWAVE_TRANSFER_EXECUTION_DISABLED',

        message:
          'Flutterwave payout transfer execution is disabled in this environment.',
      });
    }

    const secretKey =
      this.getRequiredSecretKey();

    if (
      !Number.isInteger(
        input.amount,
      ) ||
      input.amount <=
        0
    ) {
      throw new InternalServerErrorException(
        'Flutterwave transfer amount must be a positive integer',
      );
    }

    const configuredCallback =
      this.config.get<string>(
        'FLUTTERWAVE_TRANSFER_CALLBACK_URL',
      );

    const callbackUrl =
      input.callbackUrl ??
      configuredCallback ??
      undefined;

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/transfers`,
        {
          method:
            'POST',

          headers: {
            Authorization:
              `Bearer ${secretKey}`,

            'Content-Type':
              'application/json',

            Accept:
              'application/json',
          },

          body:
            JSON.stringify({
              account_bank:
                input.accountBank,

              account_number:
                input.accountNumber,

              amount:
                input.amount,

              currency:
                input.currency,

              beneficiary_name:
                input.beneficiaryName,

              reference:
                input.reference,

              narration:
                input.narration,

              destination_branch_code:
                input.destinationBranchCode,

              callback_url:
                callbackUrl,

              meta:
                input.meta,
            }),
        },
      );

    const payload =
      await this.parseJson<
        FlutterwaveTransferResponse
      >(
        response,
      );

    if (
      !response.ok ||
      payload.status !==
        'success' ||
      !payload.data?.id
    ) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave did not queue the transfer',
      );
    }

    return {
      transfer:
        payload.data,

      providerPayload:
        payload,
    };
  }

  async getTransfer(
    providerTransferId:
      string | number,
  ) {
    const secretKey =
      this.getRequiredSecretKey();

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/transfers/${encodeURIComponent(
          String(
            providerTransferId,
          ),
        )}`,
        {
          method:
            'GET',

          headers: {
            Authorization:
              `Bearer ${secretKey}`,

            Accept:
              'application/json',
          },
        },
      );

    const payload =
      await this.parseJson<
        FlutterwaveTransferResponse
      >(
        response,
      );

    if (
      !response.ok ||
      payload.status !==
        'success' ||
      !payload.data
    ) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave transfer verification failed',
      );
    }

    return payload;
  }

  async findTransferByReference(
    reference:
      string,
  ) {
    const secretKey =
      this.getRequiredSecretKey();

    const query =
      new URLSearchParams({
        reference,
      });

    const response =
      await fetch(
        `${FLUTTERWAVE_API_BASE_URL}/transfers?${query.toString()}`,
        {
          method:
            'GET',

          headers: {
            Authorization:
              `Bearer ${secretKey}`,

            Accept:
              'application/json',
          },
        },
      );

    const payload =
      await this.parseJson<
        FlutterwaveTransferListResponse
      >(
        response,
      );

    if (
      !response.ok ||
      payload.status !==
        'success'
    ) {
      throw new BadGatewayException(
        payload.message ??
          'Flutterwave transfer lookup failed',
      );
    }

    const rows =
      Array.isArray(
        payload.data,
      )
        ? payload.data
        : [];

    const exact =
      rows.find(
        transfer =>
          transfer.reference ===
          reference,
      );

    return (
      exact ??
      null
    );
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
