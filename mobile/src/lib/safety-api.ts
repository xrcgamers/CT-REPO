import {
  authenticatedRequest,
} from '@/lib/authenticated-request';

export type ComplaintStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'WAITING_FOR_USER'
  | 'RESOLVED'
  | 'CLOSED';

export type IncidentStatus =
  | 'OPEN'
  | 'IN_REVIEW'
  | 'RESOLVED'
  | 'CLOSED';

export type IncidentSeverity =
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH'
  | 'CRITICAL';

export type IncidentType =
  | 'INJURY'
  | 'MEDICAL_EVENT'
  | 'PROPERTY_DAMAGE'
  | 'HARASSMENT'
  | 'ABUSE_NEGLECT'
  | 'SAFETY_HAZARD'
  | 'MISSING_PERSON'
  | 'OTHER';

export interface ComplaintSummary {
  id: string;
  publicCode?: string;
  subject: string;
  description: string;
  status: ComplaintStatus | string;
  createdAt: string;
  updatedAt?: string;
  bookingId?: string | null;
  sessionId?: string | null;
}

export interface IncidentSummary {
  id: string;
  publicCode?: string;
  type: IncidentType | string;
  severity: IncidentSeverity | string;
  status: IncidentStatus | string;
  description: string;
  createdAt: string;
  updatedAt?: string;
  bookingId?: string | null;
  sessionId?: string | null;
}

export async function reportSessionProblem(
  input: {
    sessionId: string;
    bookingId: string;
    subject: string;
    description: string;
  },
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: {
      id: string;
      status: string;
    };
  }>('/mobile/complaints', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function reportSessionIncident(
  input: {
    sessionId: string;
    bookingId: string;
    type: IncidentType;
    severity?: IncidentSeverity;
    description: string;
    immediateActionTaken?: string;
  },
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: IncidentSummary;
  }>('/mobile/incidents', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listMyComplaints() {
  return authenticatedRequest<{
    success: true;
    data: ComplaintSummary[];
  }>('/mobile/complaints/mine');
}

export async function listMyIncidents() {
  return authenticatedRequest<{
    success: true;
    data: IncidentSummary[];
  }>('/mobile/incidents/mine');
}


export interface SessionFeedbackSummary {
  id: string;
  sessionId: string;
  rating: number;
  comment?: string | null;
  editableUntil?: string;
  createdAt?: string;
  updatedAt?: string;
}

export async function submitSessionFeedback(
  sessionId: string,
  input: { rating: number; comment?: string },
) {
  return authenticatedRequest<{
    success: true;
    message: string;
    data: SessionFeedbackSummary;
  }>(`/mobile/sessions/${sessionId}/feedback`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function listMyFeedback() {
  return authenticatedRequest<{
    success: true;
    data: SessionFeedbackSummary[];
  }>('/mobile/feedback/mine');
}
