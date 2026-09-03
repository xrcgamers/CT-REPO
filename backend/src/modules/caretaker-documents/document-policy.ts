import {
  DocumentType,
  ServiceType,
} from '@prisma/client';

/**
 * Initial Caretake credential policy.
 *
 * Keep this isolated because operations may change required credentials
 * without changing the database schema.
 *
 * A service is suspended only when a document type listed here is expired
 * or requires renewal.
 */
export const REQUIRED_DOCUMENTS_BY_SERVICE: Record<
  ServiceType,
  DocumentType[]
> = {
  [ServiceType.BABY_CARE]: [
    DocumentType.NATIONAL_ID,
    DocumentType.POLICE_CLEARANCE,
    DocumentType.MEDICAL_CERTIFICATE,
  ],

  [ServiceType.ELDERLY_CARE]: [
    DocumentType.NATIONAL_ID,
    DocumentType.POLICE_CLEARANCE,
    DocumentType.MEDICAL_CERTIFICATE,
  ],

  [ServiceType.SPECIAL_NEEDS_CARE]: [
    DocumentType.NATIONAL_ID,
    DocumentType.POLICE_CLEARANCE,
    DocumentType.MEDICAL_CERTIFICATE,
  ],

  [ServiceType.HOME_CARE]: [
    DocumentType.NATIONAL_ID,
    DocumentType.POLICE_CLEARANCE,
  ],
};

export const DOCUMENT_EXPIRY_WARNING_DAYS = 30;
