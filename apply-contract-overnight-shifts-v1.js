const fs = require('fs');
const path = require('path');

const file = path.join(
  process.cwd(),
  'backend',
  'src',
  'modules',
  'contracts',
  'contract.service.ts',
);

if (!fs.existsSync(file)) {
  throw new Error(
    `Contract service not found: ${file}`,
  );
}

let source = fs.readFileSync(file, 'utf8');

const backup = `${file}.before-overnight-shifts-v1`;

if (!fs.existsSync(backup)) {
  fs.writeFileSync(
    backup,
    source,
    'utf8',
  );
}

// ============================================================================
// 1. ADD SHARED CARE-WINDOW DURATION HELPER
// ============================================================================

if (
  !source.includes(
    'private careWindowDurationMinutes(',
  )
) {
  const anchor = `
  private minutes(
    value: string,
  ) {`;

  if (!source.includes(anchor)) {
    throw new Error(
      'Could not find minutes() helper anchor.',
    );
  }

  const helper = `
  /**
   * Returns the duration of one continuous CareTake contract shift.
   *
   * Same-day:
   *   08:00 -> 12:00 = 240 minutes
   *
   * Overnight:
   *   22:00 -> 03:00 = 300 minutes
   *
   * Start and end cannot be identical because MVP1 does not
   * interpret that as a 24-hour shift.
   */
  private careWindowDurationMinutes(
    startTime: string,
    endTime: string,
  ) {
    const startMinutes =
      this.minutes(
        startTime,
      );

    const endMinutes =
      this.minutes(
        endTime,
      );

    if (
      startMinutes ===
      endMinutes
    ) {
      throw new BadRequestException({
        code:
          'CONTRACT_DAILY_TIME_INVALID',

        message:
          'Contract care start and end times cannot be the same.',
      });
    }

    if (
      endMinutes >
      startMinutes
    ) {
      return (
        endMinutes -
        startMinutes
      );
    }

    /*
     * Overnight continuous shift.
     *
     * Example:
     *
     * 22:00 -> 03:00
     *
     * 120 minutes until midnight
     * + 180 minutes after midnight
     * = 300 minutes.
     */
    return (
      24 * 60 -
      startMinutes +
      endMinutes
    );
  }

`;

  source =
    source.replace(
      anchor,
      helper + anchor,
    );
}

// ============================================================================
// 2. PATCH CREATE-CONTRACT SCHEDULE VALIDATION
// ============================================================================

const createOld = `            const startMinutes =
              this.minutes(
                day.startTime,
              );

            const endMinutes =
              this.minutes(
                day.endTime,
              );

            if (
              endMinutes <=
              startMinutes
            ) {
              throw new BadRequestException({
                code:
                  'CONTRACT_DAILY_TIME_INVALID',
                message:
                  \`Choose an end time after the start time for \${this.friendlyDay(
                    day.dayOfWeek,
                  )}.\`,
              });
            }

            const durationMinutes =
              endMinutes -
              startMinutes;`;

const createNew = `            const durationMinutes =
              this.careWindowDurationMinutes(
                day.startTime,
                day.endTime,
              );`;

if (
  source.includes(createOld)
) {
  source =
    source.replace(
      createOld,
      createNew,
    );
}

// ============================================================================
// 3. PATCH EDIT / AMENDMENT SCHEDULE VALIDATION
// ============================================================================

const editOld = `            const durationMinutes =
              this.minutes(
                day.endTime,
              ) -
              this.minutes(
                day.startTime,
              );

            if (
              durationMinutes <=
                0 ||
              durationMinutes >
                540
            ) {`;

const editNew = `            const durationMinutes =
              this.careWindowDurationMinutes(
                day.startTime,
                day.endTime,
              );

            if (
              durationMinutes >
                540
            ) {`;

if (
  source.includes(editOld)
) {
  source =
    source.replace(
      editOld,
      editNew,
    );
}

// ============================================================================
// 4. IMPROVE DURATION ERROR MESSAGES
// ============================================================================

source =
  source.replaceAll(
    `'Each contract care day can be no longer than 9 hours in MVP1.'`,
    `'Each continuous contract shift can be no longer than 9 hours in MVP1.'`,
  );

source =
  source.replaceAll(
    `\`Choose a valid care period of no more than 9 hours for \${this.friendlyDay(
                    day.dayOfWeek,
                  )}.\``,
    `\`Choose a valid continuous care shift of no more than 9 hours for \${this.friendlyDay(
                    day.dayOfWeek,
                  )}.\``,
  );

// ============================================================================
// 5. VERIFY EXPECTED PATCHES
// ============================================================================

if (
  !source.includes(
    'private careWindowDurationMinutes(',
  )
) {
  throw new Error(
    'Overnight duration helper was not installed.',
  );
}

if (
  source.includes(
    'endMinutes <=\n              startMinutes',
  )
) {
  throw new Error(
    'Old create-contract same-day restriction still exists.',
  );
}

fs.writeFileSync(
  file,
  source,
  'utf8',
);

console.log(
  'PASS contract overnight-shift support applied.',
);
console.log(
  `Backup: ${backup}`,
);