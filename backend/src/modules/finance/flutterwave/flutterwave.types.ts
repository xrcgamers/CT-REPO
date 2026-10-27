// CARETAKE_FINANCE_MVP1_COMPLETION_V1
export interface FlutterwaveHostedPaymentResponse {
  status: string;
  message?: string;
  data?: {
    link?: string;
  };
}

export interface FlutterwaveVerificationResponse {
  status: string;
  message?: string;
  data?: {
    id?: number | string;
    tx_ref?: string;
    flw_ref?: string;
    status?: string;
    amount?: number;
    charged_amount?: number;
    currency?: string;
    customer?: {
      email?: string;
      name?: string;
      phone_number?: string;
    };
  };
}

export interface FlutterwaveWebhookPayload {
  event?: string;
  type?: string;
  data?: {
    id?: number | string;
    tx_ref?: string;
    flw_ref?: string;
    status?: string;
    amount?: number;
    currency?: string;
  };
  [key: string]: unknown;
}


export interface FlutterwaveTransferData {
  id: number;

  account_number?: string;
  bank_code?: string;

  full_name?: string;
  bank_name?: string;

  created_at?: string;

  currency: string;

  debit_currency?:
    string | null;

  amount: number;

  fee?: number;

  status:
    string;

  reference:
    string;

  narration?:
    string | null;

  complete_message?:
    string | null;

  requires_approval?:
    number;

  is_approved?:
    number;

  meta?:
    unknown;
}

export interface FlutterwaveTransferResponse {
  status:
    string;

  message?:
    string;

  data?:
    FlutterwaveTransferData;
}

export interface FlutterwaveTransferListResponse {
  status:
    string;

  message?:
    string;

  data?:
    FlutterwaveTransferData[];
}

export interface FlutterwaveBankData {
  id:
    number | string;

  code:
    string;

  name:
    string;

  has_branches?:
    boolean;

  provider_type?:
    string;
}

export interface FlutterwaveBankBranchData {
  id?:
    number | string;

  branch_code?:
    string;

  code?:
    string;

  branch_name?:
    string;

  name?:
    string;
}

export interface FlutterwaveBankListResponse {
  status:
    string;

  message?:
    string;

  data?:
    FlutterwaveBankData[];
}

export interface FlutterwaveBankBranchListResponse {
  status:
    string;

  message?:
    string;

  data?:
    FlutterwaveBankBranchData[];
}
