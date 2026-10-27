import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export type WorkspaceServiceType =
  | 'BABY_CARE'
  | 'ELDERLY_CARE'
  | 'SPECIAL_NEEDS_CARE'
  | 'HOME_CARE';

export type WorkspaceQuantityMode =
  | 'NONE'
  | 'NUMBER'
  | 'BAND'
  | 'OPTION';

export type WorkspaceRecipientScope =
  | 'SHARED'
  | 'PER_RECIPIENT'
  | 'EITHER';

export type WorkspaceQuestion = {
  code: string;
  prompt: string;
  helpText?: string | null;
  answerType:
    | 'TEXT'
    | 'INTEGER'
    | 'BOOLEAN'
    | 'SINGLE_CHOICE'
    | 'MULTI_CHOICE';
  required: boolean;
  minimumValue?: number | null;
  maximumValue?: number | null;
  options: {
    code: string;
    label: string;
    description?: string | null;
  }[];
};

export type WorkspaceItem = {
  code: string;
  displayName: string;
  description?: string | null;
  itemKind:
    | 'ACTIVITY'
    | 'TASK'
    | 'SUPPORT_NEED';
  recipientScope:
    WorkspaceRecipientScope;
  quantityMode:
    WorkspaceQuantityMode;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  allowsCustomAddon: boolean;
  requiresNotes: boolean;
  questions:
    WorkspaceQuestion[];
};

export type WorkspaceCategory = {
  code: string;
  displayName: string;
  description?: string | null;
  items:
    WorkspaceItem[];
};

export type PricingFactorOption = {
  code: string;
  label: string;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  priceAdjustment?: string | number | null;
  estimatedMinutes?: number | null;
};

export type WorkspacePricingFactor = {
  code: string;
  serviceItemCode?: string | null;
  displayName: string;
  description?: string | null;
  factorType:
    | 'ACTIVITY'
    | 'TASK'
    | 'RECIPIENT'
    | 'SUPPORT'
    | 'SCHEDULE'
    | 'SUPPLY'
    | 'ADDON';
  pricingMethod:
    | 'INCLUDED'
    | 'FIXED'
    | 'PER_UNIT'
    | 'PER_RECIPIENT'
    | 'PER_HOUR'
    | 'PER_OCCURRENCE'
    | 'PERCENT';
  amount?: string | number | null;
  estimatedMinutes?: number | null;
  minimumQuantity?: number | null;
  maximumQuantity?: number | null;
  options:
    PricingFactorOption[];
};

export type ClientServiceWorkspace = {
  service: {
    serviceType:
      WorkspaceServiceType;
    definitionId: string;
    version: number;
    displayName: string;
    shortDescription?: string | null;
    clientIntroText?: string | null;
    recipientMode:
      | 'NONE'
      | 'SINGLE'
      | 'MULTIPLE';
    durationMode:
      | 'CLIENT_CHOOSES'
      | 'CALCULATED_FROM_WORKLOAD';
    supportsRecurring: boolean;
    supportsCombinedCare: boolean;
    categories:
      WorkspaceCategory[];
  };
  pricing: {
    policyId: string;
    version: number;
    currency: string;
    servicePolicy: {
      minimumDurationMinutes?: number | null;
      durationIncrementMinutes?: number | null;
      minimumActivities?: number | null;
      maximumActivities?: number | null;
      maximumChargeableActivities?: number | null;
      additionalRecipientMode?:
        | 'NONE'
        | 'FIXED'
        | 'PERCENT';
      additionalRecipientValue?:
        | string
        | number
        | null;
    } | null;
    factors:
      WorkspacePricingFactor[];
    recurringDurations: {
      code: string;
      label: string;
      months: number;
      discountType?:
        | 'PERCENT'
        | 'FIXED'
        | null;
      discountValue?:
        | string
        | number
        | null;
    }[];
    activeSavings: {
      name: string;
      description?: string | null;
      discountType:
        | 'PERCENT'
        | 'FIXED';
      value:
        | string
        | number;
      startsAt?: string | null;
      endsAt?: string | null;
      serviceTypes?: unknown;
      weekdays?: unknown;
      contractDurationCodes?: unknown;
      pricingFactorCodes?: unknown;
      firstBookingOnly: boolean;
      stackable: boolean;
    }[];
  };
};

export async function getClientServiceWorkspace(
  serviceType:
    WorkspaceServiceType,
) {
  return authenticatedRequest<{
    success: true;
    data:
      ClientServiceWorkspace;
  }>(
    `/mobile/client/service-workspaces/${encodeURIComponent(
      serviceType,
    )}`,
  );
}
