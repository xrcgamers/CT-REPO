import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export type ContractDurationCode =
  | 'ONE_MONTH'
  | 'TWO_MONTHS'
  | 'THREE_MONTHS';

export type ContractFrequencyCode =
  | 'THREE_DAYS_WEEK'
  | 'FIVE_DAYS_WEEK';

export type ContractDurationOption = {
  code: ContractDurationCode;
  label: string;
  months: number;
};

export type ContractFrequencyOption = {
  code: ContractFrequencyCode;
  label: string;
  daysPerWeek: number;
  weeklyRate: number;
};

export type ContractPricingOptions = {
  pricingPolicyVersion:
    | number
    | string;

  currency: string;

  durations: ContractDurationOption[];

  frequencies: ContractFrequencyOption[];

  dailyCare: {
    minimumMinutes: number;
    normalPaidMinutes: number;
    freeThresholdMinutes: number;
    maximumMinutes: number;
    overtimeHourlyRate: number;
  };
};

export function getContractPricingOptions() {
  return authenticatedRequest<ContractPricingOptions>(
    '/mobile/client/pricing/contract-options',
    {
      method: 'GET',
    },
  );
}