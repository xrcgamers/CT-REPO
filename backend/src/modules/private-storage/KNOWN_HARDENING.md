# Production hardening after MVP integration

1. Add malware scanning workflow before staff opens arbitrary uploaded PDFs.
2. Optionally verify image/PDF magic bytes rather than trusting Content-Type.
3. Add lifecycle/retention policies by evidence category.
4. Add abandoned `PENDING_UPLOAD` evidence cleanup.
5. Add rate limits / per-user upload quotas.
6. Add separate staff access endpoints for Complaint/Incident evidence with
   INCIDENT_REVIEW / COMPLAINT_MANAGE and audit every staff download.
7. Consider signed response-content-disposition for nicer filenames.
8. Never include presigned URLs in application logs.
