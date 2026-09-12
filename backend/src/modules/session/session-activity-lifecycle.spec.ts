/*
 * Integration-test contract for MVP1 session activity mutation.
 * Wire these cases into the repository's normal Nest/Prisma test harness.
 *
 * 1. CLIENT + IN_PROGRESS can add a valid predefined/custom non-medical activity.
 * 2. Medical custom activity is rejected by ActivityPolicyService.
 * 3. Duplicate active title is rejected case-insensitively.
 * 4. CLIENT can remove PENDING/IN_PROGRESS/CANNOT_PERFORM/REQUIRES_REVIEW activity.
 * 5. CLIENT cannot remove COMPLETED activity.
 * 6. CARETAKER cannot add/remove through client mutation endpoints.
 * 7. COMPLETION_REQUESTED and terminal sessions reject add/remove.
 * 8. Every add/remove creates exactly one immutable SessionEvent with actor/time/activity metadata.
 * 9. Removed SessionActivity row is retained; it is never deleted.
 * 10. Caretaker can mark an activity CANNOT_PERFORM with a reason; this is the MVP1 skipped+reason report.
 */
describe('MVP1 session activity lifecycle', () => {
  it.todo('covers the integration contract documented above');
});
