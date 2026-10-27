// CARETAKE_FINANCE_MVP1_COMPLETION_V1
import {
  ConfigService,
} from '@nestjs/config';

import {
  createHmac,
} from 'crypto';

import {
  FlutterwaveClient,
} from './flutterwave.client';

import {
  FlutterwaveService,
} from './flutterwave.service';

describe(
  'Finance MVP1 Flutterwave boundaries',
  () => {
    afterEach(
      () => {
        jest.restoreAllMocks();
      },
    );

    it(
      'loads Uganda banks and bank branches through the server-side Flutterwave client',
      async () => {
        const config = {
          get: jest.fn(
            (key: string) =>
              key ===
              'FLUTTERWAVE_SECRET_KEY'
                ? 'test-secret'
                : undefined,
          ),
        } as unknown as
          ConfigService;

        const fetchMock =
          jest.spyOn(
            global,
            'fetch',
          );

        fetchMock
          .mockResolvedValueOnce(
            new Response(
              JSON.stringify({
                status:
                  'success',

                data: [
                  {
                    id:
                      12,

                    code:
                      'UGTEST',

                    name:
                      'Test Bank',

                    has_branches:
                      true,

                    provider_type:
                      'bank',
                  },
                ],
              }),
              {
                status:
                  200,

                headers: {
                  'Content-Type':
                    'application/json',
                },
              },
            ),
          )
          .mockResolvedValueOnce(
            new Response(
              JSON.stringify({
                status:
                  'success',

                data: [
                  {
                    id:
                      99,

                    branch_code:
                      'UGBRANCH',

                    branch_name:
                      'Test Branch',
                  },
                ],
              }),
              {
                status:
                  200,

                headers: {
                  'Content-Type':
                    'application/json',
                },
              },
            ),
          );

        const client =
          new FlutterwaveClient(
            config,
          );

        const banks =
          await client.getBanks(
            'UG',
          );

        const branches =
          await client
            .getBankBranches(
              12,
            );

        expect(
          banks[0].code,
        ).toBe(
          'UGTEST',
        );

        expect(
          branches[0]
            .branch_code,
        ).toBe(
          'UGBRANCH',
        );
      },
    );

    it(
      'accepts both current HMAC signatures and legacy verif-hash signatures',
      () => {
        const secret =
          'webhook-secret';

        const config = {
          get: jest.fn(
            (key: string) =>
              key ===
              'FLUTTERWAVE_SECRET_HASH'
                ? secret
                : undefined,
          ),
        } as unknown as
          ConfigService;

        const service =
          new FlutterwaveService(
            {} as any,
            config,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
            {} as any,
          );

        const rawBody =
          Buffer.from(
            '{"event":"transfer.completed"}',
          );

        const signature =
          createHmac(
            'sha256',
            secret,
          )
            .update(
              rawBody,
            )
            .digest(
              'base64',
            );

        expect(
          () =>
            service
              .verifyWebhookSignature(
                rawBody,
                signature,
              ),
        ).not.toThrow();

        expect(
          () =>
            service
              .verifyWebhookSignature(
                rawBody,
                undefined,
                secret,
              ),
        ).not.toThrow();
      },
    );
  },
);
