# Caretake Private Storage / Cloudflare R2 V2

Copy to:

```text
src/modules/private-storage/
```

Apply `APP_MODULE_PATCH.md` and `ENVIRONMENT.md`.

No Prisma migration is required.

Install:

```bash
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
npx prisma generate
npm run build
```

Implemented:
- private R2/S3 client
- short-lived signed PUT URLs
- short-lived signed GET URLs
- random non-PII storage keys
- server HEAD verification after upload
- caretaker-document upload/download authorization
- live-session evidence upload/finalize/download
- complaint evidence upload/finalize/download
- incident evidence upload/finalize/download
- session participant authorization
- complaint/incident participant authorization
- 25 MB MVP maximum
- JPEG/PNG/WEBP/PDF allowlist

Current upload TTL: 10 minutes.
Current download TTL: 5 minutes.

Important:
The bucket must remain private. A presigned URL is a bearer capability until it
expires, so never log it or store it in database/audit metadata.
