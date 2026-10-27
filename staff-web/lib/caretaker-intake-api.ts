const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1';

import { getStaffSession } from '@/lib/auth';

async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getStaffSession()?.accessToken ?? null;

  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const contentType = response.headers.get('content-type') ?? '';

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;

    if (contentType.includes('application/json')) {
      const body = await response.json().catch(() => null);
      message =
        body?.message?.message ??
        body?.message ??
        body?.error ??
        message;
    }

    throw new Error(
      Array.isArray(message) ? message.join(', ') : String(message),
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  if (contentType.includes('application/json')) {
    return (await response.json()) as T;
  }

  return (await response.blob()) as T;
}
export const caretakerIntakeApi = {
  createCandidate: (body: Record<string, unknown>) =>
  request<any>('/staff/caretaker-candidates', {
    method: 'POST',
    body: JSON.stringify(body),
  }),

  
  listCandidates: (status?: string) =>
    request<any>(
      `/staff/caretaker-candidates${
        status ? `?status=${encodeURIComponent(status)}` : ''
      }`,
    ),

  getCandidate: (id: string) =>
    request<any>(`/staff/caretaker-candidates/${id}`),

  getReadiness: (id: string) =>
    request<any>(`/staff/caretaker-candidates/${id}/readiness`),

  clearDuplicateReview: (id: string, reason: string) =>
    request<any>(`/staff/caretaker-candidates/${id}/clear-duplicate`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),

  setServices: (id: string, serviceTypes: string[]) =>
    request<any>(`/staff/caretaker-candidates/${id}/services`, {
      method: 'PUT',
      body: JSON.stringify({ serviceTypes }),
    }),

  registerCandidate: (id: string, body: Record<string, unknown> = {}) =>
    request<any>(`/staff/caretaker-candidates/${id}/register`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  startV2Review: (id: string) =>
    request<any>(`/staff/caretaker-candidates/${id}/reviews`, { method: 'POST' }),

  assessV2Requirement: (
    id: string,
    requirementCode: string,
    body: { status: string; serviceType?: string; reference?: string; notes?: string },
  ) =>
    request<any>(
      `/staff/caretaker-candidates/${id}/requirements/${encodeURIComponent(requirementCode)}`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),

  rejectV2Candidate: (id: string, reason: string) =>
    request<any>(`/staff/caretaker-candidates/${id}/reject`, {
      method: 'POST', body: JSON.stringify({ reason }),
    }),

  reopenV2Candidate: (id: string) =>
    request<any>(`/staff/caretaker-candidates/${id}/reopen`, { method: 'POST' }),

  acceptV2Candidate: (id: string, body: Record<string, unknown> = {}) =>
    request<any>(`/staff/caretaker-candidates/${id}/accept`, {
      method: 'POST', body: JSON.stringify(body),
    }),

  grantV2Override: (
    id: string,
    body: { serviceType: string; requirementCode?: string; reason: string; expiresAt?: string },
  ) =>
    request<any>(`/staff/caretaker-candidates/${id}/overrides`, {
      method: 'POST', body: JSON.stringify(body),
    }),

  revokeV2Override: (id: string, overrideId: string, reason: string) =>
    request<any>(`/staff/caretaker-candidates/${id}/overrides/${overrideId}/revoke`, {
      method: 'POST', body: JSON.stringify({ reason }),
    }),

  getCaretakerProfilePhoto: (caretakerId: string) =>
    request<any>(
      `/staff/caretakers/${caretakerId}/profile-photo`,
    ),

  requestCaretakerProfilePhotoUpload: (
    caretakerId: string,
    body: {
      mimeType: string;
      fileSize: number;
      fileName: string;
    },
  ) =>
    request<any>(
      `/staff/caretakers/${caretakerId}/profile-photo/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  completeCaretakerProfilePhotoUpload: (
    caretakerId: string,
    body: {
      storageKey: string;
      mimeType: string;
      fileSize: number;
      fileName: string;
    },
  ) =>
    request<any>(
      `/staff/caretakers/${caretakerId}/profile-photo/complete`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  removeCaretakerProfilePhoto: (caretakerId: string) =>
    request<any>(
      `/staff/caretakers/${caretakerId}/profile-photo/remove`,
      {
        method: 'POST',
      },
    ),

  uploadCaretakerProfilePhotoBlob: async (
    uploadUrl: string,
    requiredHeaders: Record<string, string>,
    file: File,
  ) => {
    const response =
      await fetch(
        uploadUrl,
        {
          method: 'PUT',
          headers:
            requiredHeaders,
          body:
            file,
        },
      );

    if (!response.ok) {
      throw new Error(
        'The caretaker photo could not be uploaded to secure storage.',
      );
    }
  },

  resendActivation: (caretakerId: string) =>
    request<any>(`/staff/caretakers/${caretakerId}/resend-activation`, { method: 'POST' }),

  bulkAcceptV2Candidates: (candidateIds: string[]) =>
    request<any>('/staff/caretaker-candidates/bulk-accept', {
      method: 'POST',
      body: JSON.stringify({ candidateIds }),
    }),

  listImports: () =>
    request<any>('/staff/recruitment-imports'),

  getImport: (id: string) =>
    request<any>(`/staff/recruitment-imports/${id}`),

  confirmImport: (id: string) =>
    request<any>(`/staff/recruitment-imports/${id}/confirm`, {
      method: 'POST',
    }),

  uploadExcel: (file: File) => {
    const form = new FormData();
    form.append('file', file);

    return request<any>('/staff/recruitment-imports/excel', {
      method: 'POST',
      body: form,
    });
  },

  downloadTemplate: async () => {
    const blob = await request<Blob>('/staff/recruitment-imports/template');
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'caretake-candidate-import-template.xlsx';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  },

  getProfilePhoto: (
    caretakerId: string,
  ) =>
    request<any>(
      `/staff/caretakers/${encodeURIComponent(
        caretakerId,
      )}/profile-photo`,
    ),

  requestProfilePhotoUpload: (
    caretakerId: string,
    body: {
      mimeType: string;
      fileSize: number;
      fileName?: string;
    },
  ) =>
    request<any>(
      `/staff/caretakers/${encodeURIComponent(
        caretakerId,
      )}/profile-photo/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  completeProfilePhotoUpload: (
    caretakerId: string,
    body: {
      mimeType: string;
      fileSize: number;
      fileName?: string;
      storageKey: string;
    },
  ) =>
    request<any>(
      `/staff/caretakers/${encodeURIComponent(
        caretakerId,
      )}/profile-photo/complete`,
      {
        method: 'POST',
        body: JSON.stringify(body),
      },
    ),

  removeProfilePhoto: (
    caretakerId: string,
  ) =>
    request<any>(
      `/staff/caretakers/${encodeURIComponent(
        caretakerId,
      )}/profile-photo/remove`,
      {
        method: 'POST',
      },
    ),

};


export async function uploadCaretakerProfilePhotoFile(
  uploadUrl: string,
  file: File,
  requiredHeaders?: Record<string, string>,
) {
  const headers =
    new Headers(
      requiredHeaders,
    );

  if (
    !headers.has(
      'Content-Type',
    )
  ) {
    headers.set(
      'Content-Type',
      file.type,
    );
  }

  const response =
    await fetch(
      uploadUrl,
      {
        method: 'PUT',
        headers,
        body: file,
      },
    );

  if (!response.ok) {
    throw new Error(
      'Profile photo upload failed before Caretake could save it.',
    );
  }
}
