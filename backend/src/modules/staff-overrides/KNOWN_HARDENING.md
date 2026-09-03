# Known hardening items

1. Serializable manual assignment can raise Prisma P2034 under contention.
   Add the shared transaction retry helper before production.
2. Staff manual assignment currently checks operational/service/time conflicts,
   but does not call the private MatchingService availability-rule evaluator.
   If availability rules should be mandatory even for manager overrides, expose
   `assertCaretakerEligibleForBooking()` publicly from MatchingService and call
   it before the transaction.
3. Staff completion increments `totalHours` using whole hours, matching the
   current session completion implementation. Convert this metric to minutes or
   decimal hours later if finer analytics are required.
4. Override notifications to Client/CT should be wired through
   Communications NotificationService.
5. Started contract sessions should also reconcile their ContractSession row
   after a staff completion; the existing contract automation reconciler can
   catch this.
6. Never allow a staff override to silently rewrite financial ledger rows.
