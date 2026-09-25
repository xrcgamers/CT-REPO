const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');

const file = path.join(
  root,
  'mobile',
  'src',
  'app',
  '(client)',
  'contracts',
  'new.tsx',
);

function fail(message) {
  console.error(`\nBatch 09B aborted: ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(file)) {
  fail('Contract form not found.');
}

const original = fs.readFileSync(file, 'utf8');
let source = original;

/*
 * The exact intact Care time section comes from the
 * pre-Batch-09 source captured before any corrective edits.
 */
const careTimeSection = `        <Section
          title="Care time"
          textColor={text}
        >
          <View
            style={
              styles.timeRow
            }
          >
            <View
              style={
                styles.timeField
              }
            >
              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: muted,
                  },
                ]}
              >
                Start
              </Text>

              <TextInput
                value={startTime}
                onChangeText={
                  setStartTime
                }
                placeholder="08:00"
                placeholderTextColor={
                  muted
                }
                style={inputStyle}
              />
            </View>

            <View
              style={
                styles.timeField
              }
            >
              <Text
                style={[
                  styles.fieldLabel,
                  {
                    color: muted,
                  },
                ]}
              >
                End
              </Text>

              <TextInput
                value={endTime}
                onChangeText={
                  setEndTime
                }
                placeholder="12:00"
                placeholderTextColor={
                  muted
                }
                style={inputStyle}
              />
            </View>
          </View>

          {options ? (
            <Text
              style={[
                styles.help,
                {
                  color: muted,
                },
              ]}
            >
              Daily care must follow CareTake's current recurring-care limits. The backend checks the minimum and maximum duration before accepting the request.
            </Text>
          ) : null}
        </Section>`;

/*
 * Locate Care time.
 */
const careTimeTitle = `title="Care time"`;
const preferredTitle = `title="Preferred caretaker"`;

const titleIndex = source.indexOf(careTimeTitle);
const preferredTitleIndex = source.indexOf(preferredTitle);

if (titleIndex < 0) {
  fail('Could not locate Care time section.');
}

if (preferredTitleIndex < 0) {
  fail('Could not locate Preferred caretaker section.');
}

if (titleIndex >= preferredTitleIndex) {
  fail('Care time / Preferred caretaker ordering is invalid.');
}

/*
 * Find the opening <Section immediately before title="Care time".
 */
const careTimeStart =
  source.lastIndexOf(
    '<Section',
    titleIndex,
  );

if (careTimeStart < 0) {
  fail('Could not locate Care time opening Section.');
}

/*
 * Find the opening <Section immediately before
 * title="Preferred caretaker".
 *
 * Everything between these boundaries is the area damaged
 * by Batch 09/09A. Replace it atomically.
 */
const preferredStart =
  source.lastIndexOf(
    '<Section',
    preferredTitleIndex,
  );

if (
  preferredStart < 0 ||
  preferredStart <= careTimeStart
) {
  fail('Could not determine safe Care time replacement boundary.');
}

const damagedRegion =
  source.slice(
    careTimeStart,
    preferredStart,
  );

/*
 * Safety: we expect this damaged region to contain the
 * recurring activity UI produced by Batch 09A.
 */
if (
  !damagedRegion.includes('Care activities') ||
  !damagedRegion.includes('ACTIVITIES[')
) {
  fail(
    'The damaged region does not contain the expected Batch 09 activity UI. No write performed.',
  );
}

/*
 * Build the activity section cleanly as a real Section,
 * matching the existing contract form structure.
 */
const activitySection = `        <Section
          title="Care activities"
          textColor={text}
        >
          <Text
            style={[
              styles.help,
              {
                color: muted,
              },
            ]}
          >
            Select the activities needed for each recurring care visit.
          </Text>

          {ACTIVITIES[
            serviceType
          ].map(item => {
            const selected =
              selectedActivities.includes(
                item,
              );

            return (
              <Choice
                key={item}
                selected={selected}
                label={item}
                onPress={() =>
                  toggleActivity(
                    item,
                  )
                }
                textColor={text}
                mutedColor={muted}
                borderColor={border}
                primaryColor={primary}
                surfaceColor={surface}
              />
            );
          })}
        </Section>`;

/*
 * Replace the entire damaged region with:
 *
 * intact Care time
 * + client-selected Care activities
 *
 * Then existing Preferred caretaker continues unchanged.
 */
const replacement =
  `${careTimeSection}

${activitySection}

        `;

source =
  source.slice(0, careTimeStart) +
  replacement +
  source.slice(preferredStart);

/*
 * Structural / semantic validation before writing.
 */
const required = [
  `title="Care time"`,
  `value={startTime}`,
  `value={endTime}`,
  `title="Care activities"`,
  `ACTIVITIES[`,
  `selectedActivities.includes(`,
  `toggleActivity(`,
  `title="Preferred caretaker"`,
  `activityNames:`,
  `selectedActivities,`,
  `Choose at least one care activity.`,
];

for (const token of required) {
  if (!source.includes(token)) {
    fail(`Required token missing after repair: ${token}`);
  }
}

const forbidden = [
  'listClientActivityTemplates',
  'ServiceActivityTemplate',
  'activityTemplates',
  'activitiesLoading',
  'activitiesError',
  'activitiesReloadKey',
  'No CareTake activities are configured',
];

for (const token of forbidden) {
  if (source.includes(token)) {
    fail(`Obsolete template dependency remains: ${token}`);
  }
}

/*
 * Exactly one of each important section.
 */
for (const token of [
  `title="Care time"`,
  `title="Care activities"`,
  `title="Preferred caretaker"`,
]) {
  const count =
    source.split(token).length - 1;

  if (count !== 1) {
    fail(
      `Expected exactly one ${token}, found ${count}.`,
    );
  }
}

/*
 * Verify final ordering.
 */
const finalCareTime =
  source.indexOf(`title="Care time"`);

const finalActivities =
  source.indexOf(`title="Care activities"`);

const finalPreferred =
  source.indexOf(`title="Preferred caretaker"`);

if (
  !(
    finalCareTime <
      finalActivities &&
    finalActivities <
      finalPreferred
  )
) {
  fail(
    'Final Care time -> Care activities -> Preferred caretaker ordering is invalid.',
  );
}

if (source === original) {
  fail('Repair produced no changes.');
}

/*
 * All checks passed.
 */
fs.writeFileSync(
  file,
  source,
  'utf8',
);

console.log('');
console.log('Batch 09B applied.');
console.log('');
console.log('Repaired:');
console.log(
  '  - mobile/src/app/(client)/contracts/new.tsx',
);
console.log('');
console.log(
  'Restored complete Care time section from the known-good pre-Batch-09 source.',
);
console.log(
  'Recurring Care activities now use the same client catalogue as normal booking.',
);
console.log(
  'Preferred caretaker and all following sections were preserved.',
);
console.log(
  'No backend, Staff Web, Prisma or database changes were made.',
);
console.log('');