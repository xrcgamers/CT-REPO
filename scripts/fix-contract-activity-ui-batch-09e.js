const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const rel =
  'mobile/src/app/(client)/contracts/new.tsx';

const file = path.join(root, rel);

function fail(message) {
  console.error(`\nBatch 09E aborted: ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(file)) {
  fail(`${rel} not found.`);
}

const original = fs.readFileSync(file, 'utf8');
let source = original;

/*
 * The recurring activity list is a vertical checklist.
 * It must NOT participate in the wrapping/flex-basis behavior
 * used by compact radio choices.
 *
 * Replace ToggleChoice with a dedicated stable checklist row.
 */

const oldToggleChoiceStart =
  source.indexOf('function ToggleChoice(');

const choiceStart =
  source.indexOf('function Choice(');

if (
  oldToggleChoiceStart < 0 ||
  choiceStart < 0 ||
  choiceStart <= oldToggleChoiceStart
) {
  fail(
    'Could not locate ToggleChoice -> Choice component boundary.',
  );
}

const newToggleChoice = `function ToggleChoice(
  props: {
    selected: boolean;
    label: string;
    detail?: string;
    onPress: () => void;
    textColor: string;
    mutedColor: string;
    borderColor: string;
    primaryColor: string;
    surfaceColor: string;
  },
) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{
        checked:
          props.selected,
      }}
      onPress={
        props.onPress
      }
      style={[
        styles.activityRow,
        {
          backgroundColor:
            props.surfaceColor,

          borderColor:
            props.selected
              ? props.primaryColor
              : props.borderColor,
        },
      ]}
    >
      <View
        style={[
          styles.checkbox,
          {
            borderColor:
              props.selected
                ? props.primaryColor
                : props.borderColor,

            backgroundColor:
              props.selected
                ? props.primaryColor
                : 'transparent',
          },
        ]}
      >
        {props.selected ? (
          <Text
            style={
              styles.checkmark
            }
          >
            ✓
          </Text>
        ) : null}
      </View>

      <View
        style={
          styles.activityText
        }
      >
        <Text
          style={[
            styles.choiceLabel,
            {
              color:
                props.textColor,
            },
          ]}
        >
          {props.label}
        </Text>

        {props.detail ? (
          <Text
            style={[
              styles.choiceDetail,
              {
                color:
                  props.mutedColor,
              },
            ]}
          >
            {props.detail}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

`;

source =
  source.slice(
    0,
    oldToggleChoiceStart,
  ) +
  newToggleChoice +
  source.slice(choiceStart);

/*
 * Replace the old flex-basis activity style with explicit
 * vertical-row styles.
 */
const oldActivityStyle = `    activityChoice: {
      flexBasis: '100%',
    },`;

if (!source.includes(oldActivityStyle)) {
  fail(
    'Expected old activityChoice style was not found.',
  );
}

const newActivityStyles = `    activityRow: {
      width: '100%',
      minHeight: 52,
      borderWidth: 1,
      borderRadius: 12,
      paddingHorizontal: 12,
      paddingVertical: 11,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },

    activityText: {
      flex: 1,
      minWidth: 0,
    },`;

source =
  source.replace(
    oldActivityStyle,
    newActivityStyles,
  );

/*
 * Give consecutive activities predictable spacing without
 * putting them in a flex-wrap container.
 */
const activityMapAnchor = `          {ACTIVITIES[
            serviceType
          ].map(item => (
            <ToggleChoice`;

if (!source.includes(activityMapAnchor)) {
  fail(
    'Could not locate recurring activity catalogue.',
  );
}

const wrappedActivityMap = `          <View
            style={
              styles.activityList
            }
          >
            {ACTIVITIES[
              serviceType
            ].map(item => (
              <ToggleChoice`;

source =
  source.replace(
    activityMapAnchor,
    wrappedActivityMap,
  );

const activityMapEnd = `              surfaceColor={surface}
            />
          ))}
        </Section>`;

if (!source.includes(activityMapEnd)) {
  fail(
    'Could not locate end of recurring activity catalogue.',
  );
}

source =
  source.replace(
    activityMapEnd,
    `              surfaceColor={surface}
              />
            ))}
          </View>
        </Section>`,
  );

/*
 * Add simple vertical list spacing.
 */
const styleAnchor = `    activityRow: {
      width: '100%',`;

if (!source.includes(styleAnchor)) {
  fail('activityRow style reconstruction failed.');
}

source =
  source.replace(
    styleAnchor,
    `    activityList: {
      width: '100%',
      gap: 8,
    },

    activityRow: {
      width: '100%',`,
  );

/*
 * Validation.
 */
const required = [
  'styles.activityList',
  'styles.activityRow',
  'styles.activityText',
  'accessibilityRole="checkbox"',
  'ACTIVITIES[',
  '<ToggleChoice',
  'title="Preferred caretaker"',
  'title="Caretaker continuity"',
  'title="Anything else?"',
];

for (const token of required) {
  if (!source.includes(token)) {
    fail(`Required UI token missing: ${token}`);
  }
}

const forbidden = [
  'styles.activityChoice',
  `activityChoice: {`,
  'styles.card',
  'styles.helperText',
];

for (const token of forbidden) {
  if (source.includes(token)) {
    fail(`Obsolete UI token remains: ${token}`);
  }
}

/*
 * Ensure section order wasn't disturbed.
 */
const activities =
  source.indexOf(
    'title="Care activities"',
  );

const preferred =
  source.indexOf(
    'title="Preferred caretaker"',
  );

const continuity =
  source.indexOf(
    'title="Caretaker continuity"',
  );

if (
  activities < 0 ||
  preferred <= activities ||
  continuity <= preferred
) {
  fail('Contract section ordering is invalid.');
}

if (source === original) {
  fail('No changes produced.');
}

fs.writeFileSync(file, source, 'utf8');

console.log('');
console.log('Batch 09E applied.');
console.log('');
console.log('Fixed:');
console.log(
  '  - recurring activities render as compact vertical checklist rows',
);
console.log(
  '  - later contract sections remain below the complete activity list',
);
console.log(
  '  - checkbox accessibility preserved',
);
console.log('');
console.log('Preserved:');
console.log(
  '  - client-owned ACTIVITIES catalogue',
);
console.log(
  '  - quote-before-submit',
);
console.log(
  '  - preferred caretaker',
);
console.log(
  '  - contract schedule and pricing',
);
console.log('');
console.log(
  'No backend, Staff Web, Prisma or database changes.',
);
console.log('');