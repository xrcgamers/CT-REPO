export type Role =
  | 'MANAGER'
  | 'ADMIN'
  | 'SUPER_ADMIN';

export type StaffPermission =
  | 'CT_REGISTER'
  | 'CT_OVERRIDE'
  | 'CT_EDIT'
  | 'CT_SUSPEND'
  | 'BOOKING_OVERRIDE'
  | 'MATCHING_MANAGE'
  | 'INCIDENT_REVIEW'
  | 'COMPLAINT_MANAGE'
  | 'CONTRACT_MANAGE'
  | 'PAYMENT_DISPUTE_MANAGE'
  | 'COMPENSATION_MANAGE'
  | 'PRICING_MANAGE'
  | 'STAFF_MANAGE'
  | 'SERVICE_REGION_MANAGE'
  | 'SYSTEM_CONFIG_MANAGE'
  | 'AUDIT_VIEW';

export interface StaffSession {
  accessToken: string;
  refreshToken?: string;
  user: {
    id: string;
    firstName?: string;
    lastName?: string;
    email: string;
    role: Role;
    permissions?: StaffPermission[];
  };
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}
