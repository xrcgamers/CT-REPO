# Caretake CT Document Verification V2

Copy this folder to:

```text
src/modules/caretaker-documents/
```

Apply `APP_MODULE_PATCH.md`.

No Prisma migration is required. The current V2 schema already contains:
- CaretakerDocument
- VerificationStatus
- DocumentType
- CaretakerService.active
- NotificationType.DOCUMENT_EXPIRING
- NotificationType.DOCUMENT_EXPIRED

Then run:

```bash
npx prisma generate
npm run build
```

Endpoints:

```text
GET   /api/v1/staff/caretakers/:caretakerId/documents
GET   /api/v1/staff/caretakers/:caretakerId/eligibility
POST  /api/v1/staff/caretakers/:caretakerId/documents
POST  /api/v1/staff/caretakers/:caretakerId/documents/:documentId/verify
POST  /api/v1/staff/caretakers/:caretakerId/documents/:documentId/reject
PATCH /api/v1/staff/caretakers/:caretakerId/services/:serviceType
```

Permissions:
- document listing/upload/verification: CT_EDIT
- manual service suspend/reactivate: CT_SUSPEND

Automatic expiry scheduler:
- queue: `caretaker-document-maintenance`
- scheduler: `caretaker-document-expiry-v1`
- daily 03:15 Africa/Kampala
- PostgreSQL remains authoritative

Important:
The scheduler directly creates IN_APP Notification rows. Push delivery can be
wired through the existing Communications notification service in the later
integration/hardening pass.
