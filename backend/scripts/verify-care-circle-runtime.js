require('dotenv').config();

const {
  PrismaClient,
} = require('@prisma/client');

const prisma =
  new PrismaClient();

function ok(label, detail = '') {
  console.log(
    `✓ ${label}${detail ? ` — ${detail}` : ''}`,
  );
}

function fail(label, detail = '') {
  console.error(
    `✗ ${label}${detail ? ` — ${detail}` : ''}`,
  );
}

async function tableExists(name) {
  const rows =
    await prisma.$queryRawUnsafe(
      `SELECT to_regclass('public.${name}')::text AS name`,
    );

  return Boolean(
    rows?.[0]?.name,
  );
}

async function columnNames(tableName) {
  const rows =
    await prisma.$queryRaw`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = ${tableName}
      ORDER BY ordinal_position
    `;

  return rows.map(
    row => row.column_name,
  );
}

async function main() {
  console.log('');
  console.log(
    'CareTake Care Circle runtime verification',
  );
  console.log(
    '------------------------------------------',
  );

  let failed = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    ok(
      'Database connection',
    );
  } catch (error) {
    fail(
      'Database connection',
      error?.message ?? String(error),
    );
    process.exitCode = 1;
    return;
  }

  const requiredTables = [
    'care_circle_memberships',
    'care_circle_invitations',
  ];

  for (const table of requiredTables) {
    try {
      const exists =
        await tableExists(table);

      if (exists) {
        ok(
          `Table ${table}`,
        );
      } else {
        failed = true;
        fail(
          `Table ${table}`,
          'missing from the live database',
        );
      }
    } catch (error) {
      failed = true;
      fail(
        `Table ${table}`,
        error?.message ??
          String(error),
      );
    }
  }

  if (!failed) {
    const expectedMembershipColumns = [
      'id',
      'careRecipientId',
      'memberUserId',
      'invitedByUserId',
      'acceptedAt',
      'revokedAt',
      'createdAt',
      'updatedAt',
    ];

    const expectedInvitationColumns = [
      'id',
      'careRecipientId',
      'invitedByUserId',
      'invitedUserId',
      'inviteeEmail',
      'inviteePhone',
      'status',
      'expiresAt',
      'acceptedAt',
      'declinedAt',
      'revokedAt',
      'createdAt',
      'updatedAt',
    ];

    const membershipColumns =
      await columnNames(
        'care_circle_memberships',
      );

    const invitationColumns =
      await columnNames(
        'care_circle_invitations',
      );

    const missingMembership =
      expectedMembershipColumns.filter(
        column =>
          !membershipColumns.includes(
            column,
          ),
      );

    const missingInvitation =
      expectedInvitationColumns.filter(
        column =>
          !invitationColumns.includes(
            column,
          ),
      );

    if (
      missingMembership.length === 0
    ) {
      ok(
        'CareCircleMembership columns',
      );
    } else {
      failed = true;
      fail(
        'CareCircleMembership columns',
        `missing: ${missingMembership.join(
          ', ',
        )}`,
      );
    }

    if (
      missingInvitation.length === 0
    ) {
      ok(
        'CareCircleInvitation columns',
      );
    } else {
      failed = true;
      fail(
        'CareCircleInvitation columns',
        `missing: ${missingInvitation.join(
          ', ',
        )}`,
      );
    }
  }

  try {
    const count =
      await prisma
        .careCircleMembership.count();

    ok(
      'Prisma CareCircleMembership query',
      `${count} row(s)`,
    );
  } catch (error) {
    failed = true;
    fail(
      'Prisma CareCircleMembership query',
      error?.message ?? String(error),
    );
  }

  try {
    const count =
      await prisma
        .careCircleInvitation.count();

    ok(
      'Prisma CareCircleInvitation query',
      `${count} row(s)`,
    );
  } catch (error) {
    failed = true;
    fail(
      'Prisma CareCircleInvitation query',
      error?.message ?? String(error),
    );
  }

  try {
    const sample =
      await prisma.careRecipient
        .findFirst({
          select: {
            id: true,
            clientId: true,
            careCircleMemberships: {
              where: {
                revokedAt: null,
              },
              select: {
                memberUserId: true,
              },
              take: 1,
            },
            careCircleInvitations: {
              where: {
                status: 'PENDING',
              },
              select: {
                id: true,
              },
              take: 1,
            },
          },
        });

    ok(
      'CareRecipient Care Circle relations',
      sample
        ? 'relation query succeeded'
        : 'relation query succeeded; no recipient rows found',
    );
  } catch (error) {
    failed = true;
    fail(
      'CareRecipient Care Circle relations',
      error?.message ?? String(error),
    );
  }

  console.log('');

  if (failed) {
    console.error(
      'Care Circle runtime is NOT ready yet.',
    );
    console.error(
      'Run `npx prisma migrate status` before applying any migration.',
    );
    process.exitCode = 1;
  } else {
    console.log(
      'Care Circle runtime database layer is ready.',
    );
    console.log(
      'No data was changed by this verifier.',
    );
  }
}

main()
  .catch(error => {
    console.error(
      'Verification failed:',
      error,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
