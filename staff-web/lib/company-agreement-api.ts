const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/api/v1';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;

  return (
    sessionStorage.getItem('accessToken') ??
    sessionStorage.getItem('staffAccessToken') ??
    sessionStorage.getItem('token')
  );
}

async function api<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    cache: 'no-store',
  });

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      body?.message?.message ??
        body?.message ??
        body?.error ??
        `${response.status} ${response.statusText}`,
    );
  }

  return body as T;
}

export type AgreementUploadRequest = {
  agreementVersion: string;
  signedAt: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  notes?: string;
};

export const companyAgreementApi = {
  list: (candidateId: string) =>
    api<any>(
      `/staff/caretaker-candidates/${candidateId}/company-agreements`,
    ),

  requestUpload: (
    candidateId: string,
    request: AgreementUploadRequest,
  ) =>
    api<any>(
      `/staff/caretaker-candidates/${candidateId}/company-agreements/request-upload`,
      {
        method: 'POST',
        body: JSON.stringify(request),
      },
    ),

  completeUpload: (
    candidateId: string,
    request: AgreementUploadRequest,
    upload: {
      storageKey: string;
      mimeType: string;
      fileSize: number;
    },
  ) =>
    api<any>(
      `/staff/caretaker-candidates/${candidateId}/company-agreements/complete-upload`,
      {
        method: 'POST',
        body: JSON.stringify({
          request,
          upload,
        }),
      },
    ),

  verify: (
    candidateId: string,
    agreementId: string,
    notes?: string,
  ) =>
    api<any>(
      `/staff/caretaker-candidates/${candidateId}/company-agreements/${agreementId}/verify`,
      {
        method: 'POST',
        body: JSON.stringify({
          notes: notes || undefined,
        }),
      },
    ),

  download: (
    candidateId: string,
    agreementId: string,
  ) =>
    api<any>(
      `/staff/caretaker-candidates/${candidateId}/company-agreements/${agreementId}/download`,
    ),
};

export async function uploadAgreementPdf(
  candidateId: string,
  file: File,
  agreementVersion: string,
  signedAt: string,
  notes?: string,
) {
  if (file.type !== 'application/pdf') {
    throw new Error('Company agreement must be a PDF file');
  }

  const request: AgreementUploadRequest = {
    agreementVersion,
    signedAt,
    fileName: file.name,
    mimeType: file.type,
    fileSize: file.size,
    notes,
  };

  const uploadResult = await companyAgreementApi.requestUpload(
    candidateId,
    request,
  );

  const upload = uploadResult.data;

  const put = await fetch(upload.uploadUrl, {
    method: upload.method ?? 'PUT',
    headers: upload.requiredHeaders ?? {
      'Content-Type': file.type,
    },
    body: file,
  });

  if (!put.ok) {
    throw new Error(
      `Private file upload failed (${put.status})`,
    );
  }

  return companyAgreementApi.completeUpload(
    candidateId,
    request,
    {
      storageKey: upload.storageKey,
      mimeType: file.type,
      fileSize: file.size,
    },
  );
}
