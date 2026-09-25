const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const file = path.join(
  root,
  'mobile', 'src', 'app',
  '(client)', 'contracts', 'new.tsx',
);

function fail(message) {
  console.error(`\nBatch 09C aborted: ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(file)) {
  fail('Contract form not found.');
}

const original = fs.readFileSync(file, 'utf8');
let source = original;

/*
 * We no longer search for Care time because Batch 09
 * destroyed its opening.
 *
 * Instead:
 *   1. find the intact Care days Section;
 *   2. find its closing </Section>;
 *   3. find intact Preferred caretaker;
 *   4. replace EVERYTHING between them.
 */

const careDaysToken =
  'title={`Care days${requiredDays ? ` — choose ${requiredDays}` : \'\'}' +
  '`}';

let careDaysTitle = source.indexOf(careDaysToken);

/*
 * Fallback to a less formatting-sensitive anchor.
 */
if (careDaysTitle < 0) {
  careDaysTitle = source.indexOf(
    'title={`Care days',
  );
}

if (careDaysTitle < 0) {
  fail('Could not locate intact Care days section.');
}

const careDaysStart =
  source.lastIndexOf(
    '<Section',
    careDaysTitle,
  );

if (careDaysStart < 0) {
  fail('Could not locate Care days opening Section.');
}

/*
 * Care days contains no nested Section, so its first
 * </Section> is its safe closing boundary.
 */
const careDaysClose =
  source.indexOf(
    '</Section>',
    careDaysTitle,
  );

if (careDaysClose < 0) {
  fail('Could not locate Care days closing Section.');
}

const afterCareDays =
  careDaysClose +
  '</Section>'.length;

const preferredTitle =
  source.indexOf(
    'title="Preferred caretaker"',
    afterCareDays,
  );

if (preferredTitle < 0) {
  fail('Could not locate intact Preferred caretaker section.');
}

const preferredStart =
  source.lastIndexOf(
    '<Section',
    preferredTitle,
  );

if (
  preferredStart < afterCareDays
) {
  fail('Invalid Preferred caretaker boundary.');
}

const damagedRegion =
  source.slice(
    afterCareDays,
    preferredStart,
  );

/*
 * Confirm this really is the Batch 09 damaged area.
 */
const damageSignals = [
  'Care activities',
  'ACTIVITIES[',
  'value={endTime}',
  'Daily care must follow CareTake',
];

const signalsFound =
  damageSignals.filter(
    token =>
      damagedRegion.includes(token),
  );

if (signalsFound.length < 3) {
  fail(
    'Region between Care days and Preferred caretaker does not match expected Batch 09 damage.',
  );
}

/*
 * Exact Care time structure recovered from the known-good
 * pre-Batch-09 source.
 */
const careTime = `
        <Section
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
 * Recurring care now mirrors normal booking:
 * client selects service-specific activities from ACTIVITIES.
 *
 * Reuse the contract form's existing Choice component.
 */
const activities = `

        <Section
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
          ].map(item => (
            <Choice
              key={item}
              selected={
                selectedActivities.includes(
                  item,
                )
              }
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
          ))}
        </Section>

        `;

/*
 * Atomic replacement of the entire corrupted region.
 */
source =
  source.slice(0, afterCareDays) +
  careTime +
  activities +
  source.slice(preferredStart);

/*
 * Validate semantics and structure BEFORE writing.
 */
const required = [
  'title="Care time"',
  'value={startTime}',
  'value={endTime}',
  'title="Care activities"',
  'ACTIVITIES[',
  'selectedActivities.includes(',
  'toggleActivity(',
  'title="Preferred caretaker"',
  'activityNames:',
  'selectedActivities,',
  'Choose at least one care activity.',
];

for (const token of required) {
  if (!source.includes(token)) {
    fail(`Required token missing: ${token}`);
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

for (const token of [
  'title="Care time"',
  'title="Care activities"',
  'title="Preferred caretaker"',
]) {
  const count =
    source.split(token).length - 1;

  if (count !== 1) {
    fail(
      `Expected exactly one ${token}; found ${count}.`,
    );
  }
}

const careDaysFinal =
  source.indexOf('title={`Care days');

const careTimeFinal =
  source.indexOf('title="Care time"');

const activitiesFinal =
  source.indexOf('title="Care activities"');

const preferredFinal =
  source.indexOf('title="Preferred caretaker"');

if (
  careDaysFinal < 0 ||
  !(
    careDaysFinal <
    careTimeFinal &&
    careTimeFinal <
    activitiesFinal &&
    activitiesFinal <
    preferredFinal
  )
) {
  fail(
    'Final section ordering is invalid.',
  );
}

/*
 * Ensure start/end fields occur only once.
 */
for (const token of [
  'value={startTime}',
  'value={endTime}',
]) {
  const count =
    source.split(token).length - 1;

  if (count !== 1) {
    fail(
      `Expected exactly one ${token}; found ${count}.`,
    );
  }
}

if (source === original) {
  fail('Recovery produced no changes.');
}

fs.writeFileSync(
  file,
  source,
  'utf8',
);

console.log('');
console.log('Batch 09C applied.');
console.log('');
console.log('Recovered:');
console.log('  Care days');
console.log('    -> Care time');
console.log('    -> Care activities');
console.log('    -> Preferred caretaker');
console.log('');
console.log(
  'The entire previously damaged JSX region was replaced atomically.',
);
console.log(
  'No Staff Web, backend, Prisma or database files were changed.',
);
console.log('');