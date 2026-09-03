# Initial required-document policy

The policy is isolated in `document-policy.ts`; it is intentionally not
hard-coded into the Prisma schema.

Initial MVP requirement:

```text
BABY_CARE
- NATIONAL_ID
- POLICE_CLEARANCE
- MEDICAL_CERTIFICATE

ELDERLY_CARE
- NATIONAL_ID
- POLICE_CLEARANCE
- MEDICAL_CERTIFICATE

SPECIAL_NEEDS_CARE
- NATIONAL_ID
- POLICE_CLEARANCE
- MEDICAL_CERTIFICATE

HOME_CARE
- NATIONAL_ID
- POLICE_CLEARANCE
```

`FIRST_AID_CERT`, `CPR_CERT`, `TRAINING_CERTIFICATE`, academic certificates and
references are still stored/verified, but are not yet universal blocking
credentials because the exact Caretake operations policy has not been finalized.

When the business policy is finalized, change only
`REQUIRED_DOCUMENTS_BY_SERVICE`.

The backend never deletes expired documents. Historical verification evidence
must remain auditable.
