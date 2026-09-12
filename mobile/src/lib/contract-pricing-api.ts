import { authenticatedRequest } from '@/lib/authenticated-request';
import type { ContractFrequency } from '@/lib/contracts-api';
import { ContractDurationCode } from './pricing-api';

export type ContractDuration =
  | 'ONE_MONTH'
  | 'TWO_MONTHS'
  | 'THREE_MONTHS';

export type ContractFrequencyCode = ContractFrequency;

export type ContractPricingDurationOption = {
  code: ContractDuration;
  label: string;
  months: number;
};

export type ContractPricingFrequencyOption = {
  code: ContractFrequencyCode;
  label: string;
  daysPerWeek: number;
  weeklyRate: number;
};

export type ContractPricingOptions = {
  pricingPolicyVersion: number | string;
  currency: string;

  durations: ContractPricingDurationOption[];
  frequencies: ContractPricingFrequencyOption[];

  dailyCare: {
    minimumMinutes: number;
    normalPaidMinutes: number;
    freeThresholdMinutes: number;
    maximumMinutes: number;
    overtimeHourlyRate: number;
  };
};

export async function getContractPricingOptions() {
  return authenticatedRequest<ContractPricingOptions>(
    '/mobile/client/pricing/contract-options',
    {
      method: 'GET',
    },
  );
}