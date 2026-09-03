# Known hardening items

1. Add a shared Prisma Serializable transaction retry helper for P2034.
2. Wire `/transactions/:id/verify` into the existing Flutterwave verification
   queue so the endpoint both flags the row and enqueues an immediate server
   verification job.
3. Commission waiver authority currently uses COMPENSATION_MANAGE. If Caretake
   later creates a dedicated COMMISSION_MANAGE permission, switch to that.
4. For payment dispute resolution, review whether changing
   `confirmedReceivedAmount` should create compensating CommissionObligation
   adjustments when earlier commission obligations already exist.
5. Do not mutate old ledger entries. Corrections must remain append-only.
6. Add dual approval for unusually large refunds/waivers once the business
   threshold is configured.
