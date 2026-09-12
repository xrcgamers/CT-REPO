import { BadRequestException } from '@nestjs/common';
import { BookingActivitySource, ServiceType } from '@prisma/client';
import { ActivityPolicyService } from './activity-policy.service';

describe('ActivityPolicyService', () => {
  const prisma = {
    serviceActivityTemplate: {
      findMany: jest.fn(),
    },
  } as any;

  const service = new ActivityPolicyService(prisma);

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('canonicalizes an active predefined activity', async () => {
    prisma.serviceActivityTemplate.findMany.mockResolvedValue([
      { title: 'Meal Preparation' },
    ]);

    await expect(
      service.validateBookingActivities(
        ServiceType.ELDERLY_CARE,
        [' meal preparation '],
      ),
    ).resolves.toEqual([
      {
        title: 'Meal Preparation',
        source: BookingActivitySource.PREDEFINED,
      },
    ]);
  });

  it('allows a non-medical custom activity', async () => {
    prisma.serviceActivityTemplate.findMany.mockResolvedValue([]);

    await expect(
      service.validateBookingActivities(
        ServiceType.HOME_CARE,
        ['Fold clean laundry'],
      ),
    ).resolves.toEqual([
      {
        title: 'Fold clean laundry',
        source: BookingActivitySource.CUSTOM,
      },
    ]);
  });

  it('rejects a medical custom activity', async () => {
    prisma.serviceActivityTemplate.findMany.mockResolvedValue([]);

    await expect(
      service.validateBookingActivities(
        ServiceType.ELDERLY_CARE,
        ['Administer medication dose'],
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deduplicates trimmed activities', async () => {
    prisma.serviceActivityTemplate.findMany.mockResolvedValue([]);

    const result = await service.validateBookingActivities(
      ServiceType.HOME_CARE,
      ['Laundry', 'Laundry', ' Laundry '],
    );

    expect(result).toHaveLength(1);
  });
});
