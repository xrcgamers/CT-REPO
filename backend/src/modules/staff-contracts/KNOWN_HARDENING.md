# Known hardening items

1. Relief assignment should ultimately call a shared public
   `MatchingService.assertCaretakerEligibleForWindow()` method so normal
   bookings and contract relief use exactly one eligibility engine.
2. Cancelling an entire contract currently marks future ContractSession rows
   CANCELLED_BY_CLIENT because the schema has no staff/system cancellation
   ContractSessionStatus. Consider adding CANCELLED_BY_STAFF later if
   operational reporting needs the distinction.
3. Amendment approval records approval; applying arbitrary proposed JSON to the
   live Contract is intentionally NOT automatic here. Existing contract
   amendment application logic should remain authoritative.
4. Compensation approval does not automatically issue a refund/credit. Existing
   compensation/finance application logic must perform the append-only financial
   action after approval.
5. Add notifications to Client and CT after staff contract interventions.
