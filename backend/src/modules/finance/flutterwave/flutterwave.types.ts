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
