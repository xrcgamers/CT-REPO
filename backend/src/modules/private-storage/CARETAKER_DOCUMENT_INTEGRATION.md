# Caretaker document integration

The existing `CaretakerDocumentService.addDocument()` currently accepts a
`storageKey`.

New UI sequence:

1. Request upload:
```text
POST /api/v1/staff/caretakers/:caretakerId/documents/upload-url
```

2. PUT file directly to returned `uploadUrl` using the exact returned
   `Content-Type` header.

3. Call the existing:
```text
POST /api/v1/staff/caretakers/:caretakerId/documents
```

Use the returned `storageKey`, plus `fileName`, `mimeType`, `fileSize`,
document type and expiry metadata.

4. Staff reviewing an existing document uses:
```text
GET /api/v1/staff/caretakers/:caretakerId/documents/:documentId/download-url
```

This keeps the existing document-verification module unchanged.
