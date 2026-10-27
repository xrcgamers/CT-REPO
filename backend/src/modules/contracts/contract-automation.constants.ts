export const CONTRACT_AUTOMATION_QUEUE =
  'contract-automation';

/*
 * Periodic recovery/maintenance job.
 */
export const CONTRACT_AUTOMATION_JOB =
  'contract-maintenance';

/*
 * Immediate job used when a contract becomes eligible for
 * primary-caretaker matching.
 */
export const CONTRACT_PRIMARY_MATCH_JOB =
  'contract-primary-match';

export const CONTRACT_AUTOMATION_SCHEDULER_ID =
  'contract-maintenance-v1';

export const CONTRACT_AUTOMATION_INTERVAL_MS =
  15 * 60 * 1000;

export const CONTRACT_MATERIALIZE_HOURS_AHEAD =
  10;