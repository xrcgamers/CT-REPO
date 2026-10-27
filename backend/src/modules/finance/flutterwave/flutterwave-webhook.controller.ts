// CARETAKE_FINANCE_MVP1_COMPLETION_V1
import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import {
  Request,
} from 'express';

import {
  FlutterwaveService,
} from './flutterwave.service';
import {
  FlutterwaveWebhookPayload,
} from './flutterwave.types';

@Controller(
  'webhooks/flutterwave',
)
export class FlutterwaveWebhookController {
  constructor(
    private readonly service:
      FlutterwaveService,
  ) {}

  @Post()
  @HttpCode(200)
  async webhook(
    @Req()
    req: RawBodyRequest<Request>,
    @Headers(
      'flutterwave-signature',
    )
    signature:
      string | undefined,

    @Headers(
      'verif-hash',
    )
    legacyHash:
      string | undefined,

    @Body()
    payload:
      FlutterwaveWebhookPayload,
  ) {
    this.service.verifyWebhookSignature(
      req.rawBody,
      signature,
      legacyHash,
    );

    await this.service.acceptWebhook(
      payload,
    );

    return {
      received: true,
    };
  }
}
