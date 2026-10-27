<!-- CARETAKE_FINANCE_MVP1_COMPLETION_V1 -->
# CareTake Finance MVP1 Production Runbook

## Scope

This runbook covers contract client funding and CareTake-to-caretaker
contract payouts. Ordinary booking payments remain direct
client-to-caretaker payments and are not gateway-enabled.

## Required infrastructure

- PostgreSQL with all Prisma migrations deployed.
- Redis reachable by the backend BullMQ workers.
- HTTPS public backend.
- Flutterwave production account with Uganda collections and transfers enabled.
- Expo push configuration for caretaker notifications.

## Environment

Required for production payment collection:

```
NODE_ENV=production
FLUTTERWAVE_SECRET_KEY=...
FLUTTERWAVE_SECRET_HASH=...
FLUTTERWAVE_REDIRECT_URL=https://...
```

Required before enabling live caretaker transfers:

```
FLUTTERWAVE_API_EXECUTION_ENABLED=true
FLUTTERWAVE_TRANSFER_CALLBACK_URL=https://<api-host>/api/v1/webhooks/flutterwave
```

Redis:

```
REDIS_HOST=...
REDIS_PORT=6379
REDIS_PASSWORD=...
```

Never place Flutterwave secrets in mobile or staff-web environment files.

## Flutterwave dashboard

1. Configure the webhook URL:
   `https://<api-host>/api/v1/webhooks/flutterwave`.
2. Configure the same secret hash as `FLUTTERWAVE_SECRET_HASH`.
3. Enable webhook retries.
4. Confirm Uganda transfers are enabled before setting
   `FLUTTERWAVE_API_EXECUTION_ENABLED=true`.

The backend accepts the legacy v3 `verif-hash` header and the newer
HMAC `flutterwave-signature` header. Transfer webhook payloads do not
directly mutate payout money state. They enqueue a provider re-query.

## Release procedure

1. Deploy backend with transfer execution disabled.
2. Run:
   - `npx prisma generate`
   - `npx prisma migrate deploy`
   - `npm test -- flutterwave-finance-mvp1.spec.ts --runInBand`
   - `npx tsc --noEmit --incremental false`
   - `npm run build`
3. Deploy mobile/staff builds.
4. Verify bank and branch selectors return live Uganda provider data.
5. Verify webhook signature rejection with an invalid signature.
6. Run one controlled test transfer for each payout rail.
7. Only then set `FLUTTERWAVE_API_EXECUTION_ENABLED=true`.

## MVP1 finance test matrix

| Scenario | Expected result |
| --- | --- |
| MTN destination verified | ACTIVE and caretaker notified |
| Airtel destination verified | ACTIVE and caretaker notified |
| Uganda bank selected | Bank code and branch code come from backend provider lookup |
| Destination rejected | REJECTED, reason visible to caretaker |
| Rejected destination edited | PENDING_VERIFICATION and stale rejection metadata cleared |
| AFTER_EACH_SESSION release | EARNED can move to PROCESSING immediately |
| WEEKLY early release | blocked until next Monday 00:00 Kampala |
| Base payout release | immutable destination snapshot, caretaker notified PROCESSING |
| Supplemental release | immutable destination snapshot, caretaker notified PROCESSING |
| Duplicate submit | one provider transfer only |
| Remote success/local failure | deterministic reference recovery, no second transfer |
| Transfer webhook SUCCESSFUL | queued provider re-query; local state becomes PAID only after reference/currency/amount verification |
| Transfer webhook FAILED | queued provider re-query; local state becomes FAILED only after verification |
| Duplicate success webhook | PAID remains monotonic; duplicate notification suppressed |
| Failed transfer retry | old transfer rechecked before a new retry reference is used |
| Invalid webhook signature | HTTP 401; no queue/state mutation |
| Provider amount mismatch | payout state not promoted to PAID |
| Provider currency mismatch | payout state not promoted to PAID |
| Provider reference mismatch | payout state not promoted to PAID |
| Transfer execution gate false | no live provider transfer is created |

## Operational recovery

For a payout stuck in PROCESSING:

1. Use staff Reconcile.
2. If the provider returns SUCCESSFUL, CareTake marks PAID.
3. If the provider returns FAILED, CareTake marks FAILED.
4. Use Safe retry only from FAILED; retry first rechecks the old provider transfer.
5. Never manually rewrite PAID to another status.

For a payout with no provider result yet, leave it PROCESSING and
reconcile later. Do not create a second transfer outside the safe retry
path.

## Monitoring

Alert on:

- BullMQ verification jobs repeatedly failing.
- PROCESSING payouts with old `lastReconciledAt`.
- FAILED payouts.
- webhook signature failures.
- Flutterwave bank/branch lookup failures.
- production startup failure caused by missing Flutterwave configuration.
