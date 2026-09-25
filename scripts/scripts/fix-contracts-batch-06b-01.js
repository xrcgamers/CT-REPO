const fs = require('fs');
const path = require('path');

const root = process.cwd();

const files = [
  'mobile/src/app/(client)/contracts/index.tsx',
  'mobile/src/app/(client)/contracts/new.tsx',
];

function patch(rel) {
  const abs = path.join(root, rel);

  if (!fs.existsSync(abs)) {
    throw new Error(`Missing file: ${rel}`);
  }

  let src = fs.readFileSync(abs, 'utf8');
  const original = src;

  /*
   * Current CareTake theme exposes secondaryText,
   * not textMuted.
   */
  src = src.replace(
    /theme\.colors\.textMuted/g,
    'theme.colors.secondaryText',
  );

  /*
   * ContractCaretaker exposes displayName rather than
   * firstName / lastInitial.
   */
  if (
    rel.endsWith('contracts/index.tsx')
  ) {
    const oldBlock = `              const caretakerName =
                caretaker
                  ? [
                      caretaker.firstName,
                      caretaker.lastInitial,
                    ]
                      .filter(Boolean)
                      .join(' ')
                  : null;`;

    const newBlock = `              const caretakerName =
                caretaker?.displayName ??
                null;`;

    if (src.includes(oldBlock)) {
      src = src.replace(
        oldBlock,
        newBlock,
      );
    } else if (
      src.includes(
        'caretaker.firstName',
      ) ||
      src.includes(
        'caretaker.lastInitial',
      )
    ) {
      throw new Error(
        `${rel}: caretaker-name block changed; refusing unsafe edit.`,
      );
    }
  }

  if (src === original) {
    console.log(
      `No change required: ${rel}`,
    );

    return;
  }

  fs.writeFileSync(
    abs,
    src,
    'utf8',
  );

  console.log(
    `Fixed: ${rel}`,
  );
}

for (const file of files) {
  patch(file);
}

console.log(
  'Batch 06B fix 01 complete.',
);