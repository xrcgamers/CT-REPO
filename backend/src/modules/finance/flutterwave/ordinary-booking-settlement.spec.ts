// CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1_1_TEST_FIX
// CARETAKE_ORDINARY_BOOKING_SETTLEMENT_E2E_V1
import {
  ConfigService,
} from '@nestjs/config';

import {
  Role,
  TransactionProvider,
  TransactionStatus,
} from '@prisma/client';

import {
  FlutterwaveService,
} from './flutterwave.service';

function createService(
  prisma:
    any,

  client:
    any = {},
) {
  return new FlutterwaveService(
    prisma,

    {
      get:
        jest.fn(),
    } as unknown as
      ConfigService,

    client,

    {
      enqueueVerification:
        jest.fn(),
      enqueueTransferVerification:
        jest.fn(),
    } as any,

    {
      create:
        jest.fn(),
    } as any,

    {} as any,
    {} as any,
  );
}

describe(
  'ordinary booking caretaker -> CareTake settlement',
  () => {
    it(
      'reuses an existing pending commission checkout instead of creating a duplicate',
      async () => {
        const existing = {
          id:
            'tx-existing',

          caretakerId:
            'ct-1',

          provider:
            TransactionProvider.FLUTTERWAVE,

          currency:
            'UGX',

          amount:
            12000,

          status:
            TransactionStatus.PENDING,

          checkoutUrl:
            'https://checkout.example.test',

          items:
            [],
        };

        const prisma = {
          caretakerProfile: {
            findUnique:
              jest.fn()
                .mockResolvedValue({
                  id:
                    'ct-1',

                  user: {
                    email:
                      'caretaker@example.test',

                    phone:
                      '+256700000000',

                    firstName:
                      'Care',

                    lastName:
                      'Taker',
                  },
                }),
          },

          paymentTransaction: {
            findFirst:
              jest.fn()
                .mockResolvedValue(
                  existing,
                ),
          },
        };

        const client = {
          createHostedPayment:
            jest.fn(),
        };

        const service =
          createService(
            prisma,
            client,
          );

        const result =
          await service
            .initiateCommissionPayment(
              'user-1',
              Role.CARETAKER,
              {} as any,
            );

        expect(
          result.idempotent,
        ).toBe(
          true,
        );

        expect(
          result.data.checkoutUrl,
        ).toBe(
          existing.checkoutUrl,
        );

        expect(
          client.createHostedPayment,
        ).not.toHaveBeenCalled();
      },
    );

    it(
      'releases PAYMENT_PENDING obligations when Flutterwave verifies a terminal failed commission payment',
      async () => {
        const transaction = {
          id:
            'tx-failed',

          caretakerId:
            'ct-1',

          provider:
            TransactionProvider.FLUTTERWAVE,

          providerReference:
            'CTK-COM-TEST',

          providerTransactionId:
            null,

          currency:
            'UGX',

          amount:
            12000,

          status:
            TransactionStatus.PENDING_VERIFICATION,

          items: [
            {
              commissionObligationId:
                'ob-1',

              amount:
                12000,
            },
          ],
        };

        const prisma = {
          paymentTransaction: {
            findFirst:
              jest.fn()
                .mockResolvedValue(
                  transaction,
                ),

            update:
              jest.fn()
                .mockResolvedValue({
                  ...transaction,

                  status:
                    TransactionStatus.FAILED,
                }),
          },

          caretakerProfile: {
            findUnique:
              jest.fn()
                .mockResolvedValue({
                  userId:
                    'user-1',
                }),
          },

          notification: {
            findFirst:
              jest.fn()
                .mockResolvedValue(
                  null,
                ),
          },
        };

        const client = {
          verifyTransaction:
            jest.fn()
                .mockResolvedValue({
                  status:
                    'success',

                  data: {
                    id:
                      4001,

                    tx_ref:
                      transaction.providerReference,

                    status:
                      'failed',

                    amount:
                      transaction.amount,

                    currency:
                      transaction.currency,
                  },
                }),
        };

        const service =
          createService(
            prisma,
            client,
          );

        const release =
          jest.spyOn(
            service as any,
            'releaseFailedInitiation',
          )
            .mockResolvedValue(
              undefined,
            );

        const notify =
          jest.spyOn(
            service as any,
            'notifyCommissionPaymentOnce',
          )
            .mockResolvedValue(
              undefined,
            );

        const result =
          await service
            .verifyAndSettle(
              transaction.providerReference,
              '4001',
            );

        expect(
          release,
        ).toHaveBeenCalledWith(
          transaction.id,
        );

        expect(
          result,
        ).toMatchObject({
          failed:
            true,
        });

        expect(
          notify,
        ).toHaveBeenCalled();
      },
    );
  },
);
