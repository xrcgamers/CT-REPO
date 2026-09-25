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
  console.error(`\nBatch 09D aborted: ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(file)) {
  fail('Contract form not found.');
}

const original = fs.readFileSync(file, 'utf8');
let source = original;

/*
 * Current corruption is bounded by:
 *
 *   intact Who needs care? </Section>
 *   [DAMAGED MIDDLE]
 *   intact Preferred caretaker <Section>
 *
 * Reconstruct that entire middle instead of attempting
 * another partial JSX repair.
 */

const whoTitle = 'title="Who needs care?"';
const preferredTitle = 'title="Preferred caretaker"';

const whoTitleIndex = source.indexOf(whoTitle);
const preferredTitleIndex = source.indexOf(preferredTitle);

if (whoTitleIndex < 0) {
  fail('Could not locate Who needs care? section.');
}

if (preferredTitleIndex < 0) {
  fail('Could not locate Preferred caretaker section.');
}

const whoClose = source.indexOf(
  '</Section>',
  whoTitleIndex,
);

if (whoClose < 0) {
  fail('Could not locate end of Who needs care? section.');
}

const afterWho =
  whoClose + '</Section>'.length;

const preferredStart =
  source.lastIndexOf(
    '<Section',
    preferredTitleIndex,
  );

if (preferredStart <= afterWho) {
  fail('Invalid reconstruction boundaries.');
}

const damaged =
  source.slice(
    afterWho,
    preferredStart,
  );

/*
 * Verify we are operating on the known Batch 09 corruption.
 */
for (const token of [
  'title="Type of care"',
  'value={endTime}',
  'Care activities',
  'ACTIVITIES[',
]) {
  if (!damaged.includes(token)) {
    fail(
      `Expected corruption marker missing: ${token}`,
    );
  }
}

/*
 * Complete middle of the recurring-care form.
 *
 * This restores:
 *   Type of care
 *   Care location
 *   Frequency
 *   Duration
 *   Start date
 *   Care days
 *   Care time
 *   Care activities
 *
 * Activities use the same client-owned ACTIVITIES catalogue
 * as normal one-time booking.
 */
const middle = `

        <Section
          title="Type of care"
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {SERVICES.map(
              item => (
                <Choice
                  key={
                    item.code
                  }
                  compact
                  selected={
                    serviceType ===
                    item.code
                  }
                  label={
                    item.label
                  }
                  onPress={() =>
                    setServiceType(
                      item.code,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="Where is care needed?"
          textColor={text}
        >
          {visibleLocations.length ? (
            visibleLocations.map(
              location => (
                <Choice
                  key={
                    location.id
                  }
                  selected={
                    locationId ===
                    location.id
                  }
                  label={
                    location.label?.trim() ||
                    location.addressText
                  }
                  detail={
                    location.label?.trim()
                      ? location.addressText
                      : undefined
                  }
                  onPress={() =>
                    setLocationId(
                      location.id,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )
          ) : (
            <Text
              style={{
                color: muted,
              }}
            >
              Add a saved care location before arranging recurring care.
            </Text>
          )}
        </Section>

        <Section
          title="How often?"
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {options?.frequencies.map(
              item => (
                <Choice
                  key={
                    item.code
                  }
                  compact
                  selected={
                    frequency ===
                    item.code
                  }
                  label={
                    item.label
                  }
                  onPress={() =>
                    setFrequency(
                      item.code,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="For how long?"
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {options?.durations.map(
              item => (
                <Choice
                  key={
                    item.code
                  }
                  compact
                  selected={
                    duration ===
                    item.code
                  }
                  label={
                    item.label
                  }
                  onPress={() =>
                    setDuration(
                      item.code,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

        <Section
          title="Start date"
          textColor={text}
        >
          <TextInput
            value={startDate}
            onChangeText={
              setStartDate
            }
            placeholder="YYYY-MM-DD"
            placeholderTextColor={
              muted
            }
            autoCapitalize="none"
            style={inputStyle}
          />

          {endDate ? (
            <Text
              style={[
                styles.help,
                {
                  color: muted,
                },
              ]}
            >
              Planned end date: {endDate}
            </Text>
          ) : null}
        </Section>

        <Section
          title={\`Care days\${requiredDays ? \` — choose \${requiredDays}\` : ''}\`}
          textColor={text}
        >
          <View
            style={
              styles.wrap
            }
          >
            {DAYS.map(
              day => (
                <Choice
                  key={
                    day.code
                  }
                  compact
                  selected={
                    selectedDays.includes(
                      day.code,
                    )
                  }
                  label={
                    day.label
                  }
                  onPress={() =>
                    toggleDay(
                      day.code,
                    )
                  }
                  textColor={text}
                  mutedColor={muted}
                  borderColor={border}
                  primaryColor={primary}
                  surfaceColor={surface}
                />
              ),
            )}
          </View>
        </Section>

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
        </Section>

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
            <ToggleChoice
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
 * Replace the entire corrupted middle atomically.
 */
source =
  source.slice(0, afterWho) +
  middle +
  source.slice(preferredStart);

/*
 * Remove stale Batch 07C activity-template-only styles.
 * They are no longer used.
 */
const staleStyles = [
  'activityStatus',
  'activityList',
  'activityErrorCard',
  'activityRetryButton',
];

for (const styleName of staleStyles) {
  const re = new RegExp(
    `\\n\\s*${styleName}:\\s*\\{[\\s\\S]*?\\n\\s*\\},`,
  );

  source = source.replace(
    re,
    '',
  );
}

/*
 * Semantic validation before writing.
 */
const required = [
  `import {
  ACTIVITIES,
} from '@/features/client/services';`,

  'title="Who needs care?"',
  'title="Type of care"',
  'title="Where is care needed?"',
  'title="How often?"',
  'title="For how long?"',
  'title="Start date"',
  'title={`Care days',
  'title="Care time"',
  'title="Care activities"',
  'title="Preferred caretaker"',
  'title="Caretaker continuity"',
  'title="Anything else?"',

  'SERVICES.map(',
  'visibleLocations.map(',
  'options?.frequencies.map(',
  'options?.durations.map(',
  'DAYS.map(',
  'value={startTime}',
  'value={endTime}',
  'ACTIVITIES[',
  '<ToggleChoice',
  'toggleActivity(',
  'activityNames:',
  'selectedActivities,',
  'preferredCaretakerId:',
  'getContractPriceQuote({',
  'createClientContract({',
];

for (const token of required) {
  if (!source.includes(token)) {
    fail(
      `Required feature missing after reconstruction: ${token}`,
    );
  }
}

/*
 * Ensure the mistaken template dependency is completely gone.
 */
const forbidden = [
  'listClientActivityTemplates',
  'ServiceActivityTemplate',
  'activityTemplates',
  'activitiesLoading',
  'activitiesError',
  'activitiesReloadKey',
  'No CareTake activities are configured',
  'styles.card',
  'styles.helperText',
];

for (const token of forbidden) {
  if (source.includes(token)) {
    fail(
      `Obsolete Batch 07C/09 token remains: ${token}`,
    );
  }
}

/*
 * Critical sections must occur exactly once.
 */
for (const token of [
  'title="Type of care"',
  'title="Where is care needed?"',
  'title="How often?"',
  'title="For how long?"',
  'title="Start date"',
  'title={`Care days',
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

/*
 * Input controls must also be unique.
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

/*
 * Validate section ordering.
 */
const ordered = [
  'title="Who needs care?"',
  'title="Type of care"',
  'title="Where is care needed?"',
  'title="How often?"',
  'title="For how long?"',
  'title="Start date"',
  'title={`Care days',
  'title="Care time"',
  'title="Care activities"',
  'title="Preferred caretaker"',
  'title="Caretaker continuity"',
  'title="Anything else?"',
];

let last = -1;

for (const token of ordered) {
  const index =
    source.indexOf(token);

  if (index <= last) {
    fail(
      `Invalid section ordering at ${token}`,
    );
  }

  last = index;
}

/*
 * Preserve the important behavior already implemented.
 */
for (const token of [
  'setQuote(null);',
  'validateForQuote()',
  'validateForSubmit()',
  `return 'Choose at least one care activity.';`,
  `'Check the recurring-care price before submitting the request.'`,
  'sameCaretakerPreferred:',
  'preferredCaretakerId ||',
]) {
  if (!source.includes(token)) {
    fail(
      `Existing contract behavior would be lost: ${token}`,
    );
  }
}

if (source === original) {
  fail('Reconstruction produced no changes.');
}

/*
 * Write only after every check passes.
 */
fs.writeFileSync(
  file,
  source,
  'utf8',
);

console.log('');
console.log('Batch 09D applied.');
console.log('');
console.log('Reconstructed:');
console.log('  - Type of care');
console.log('  - Care location');
console.log('  - Frequency');
console.log('  - Duration');
console.log('  - Start date');
console.log('  - Care days');
console.log('  - Care time');
console.log('  - Client-selected care activities');
console.log('');
console.log('Preserved:');
console.log('  - recipients');
console.log('  - pricing / quote-before-submit');
console.log('  - 1/2/3 month policy-driven durations');
console.log('  - policy-driven frequencies');
console.log('  - favourite caretaker preference');
console.log('  - caretaker continuity');
console.log('  - notes');
console.log('  - contract submission');
console.log('  - client theme support');
console.log('');
console.log(
  'No backend, Staff Web, Prisma or database files changed.',
);
console.log('');