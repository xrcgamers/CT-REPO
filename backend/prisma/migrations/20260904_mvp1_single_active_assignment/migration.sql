-- MVP1 concurrency safety invariant.
-- Legacy transport/journey structures are intentionally untouched.
--
-- A booking may have historical REPLACED/CANCELLED/COMPLETED assignments,
-- but at most one ACTIVE assignment.
CREATE UNIQUE INDEX IF NOT EXISTS "caretaker_assignments_one_active_per_booking"
ON "caretaker_assignments" ("bookingId")
WHERE "status" = 'ACTIVE';
