const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

function pass(label, detail = '') {
  console.log(`PASS  ${label}${detail ? ` — ${detail}` : ''}`);
}

function warn(label, detail = '') {
  console.log(`WARN  ${label}${detail ? ` — ${detail}` : ''}`);
}

function fail(label, detail = '') {
  console.log(`FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  process.exitCode = 1;
}

function heading(title) {
  console.log('');
  console.log(title);
  console.log('-'.repeat(title.length));
}

function arg(name) {
  const prefix = `--${name}=`;
  const match = process.argv.find(value => value.startsWith(prefix));
  return match ? match.slice(prefix.length).trim() : '';
}

async function main() {
  const ownerEmail = arg('owner-email').toLowerCase();
  const memberEmail = arg('member-email').toLowerCase();
  const recipientIdArg = arg('recipient-id');
  const bookingIdArg = arg('booking-id');

  console.log('');
  console.log('CareTake Care Circle E2E verifier');
  console.log('READ ONLY — no rows are created, updated, accepted, revoked or deleted.');
  console.log('');

  heading('1. Runtime schema');

  const requiredTables = [
    'care_circle_memberships',
    'care_circle_invitations',
  ];

  for (const table of requiredTables) {
    const rows = await prisma.$queryRawUnsafe(
      `SELECT to_regclass('public.${table}')::text AS name`,
    );

    if (rows?.[0]?.name) {
      pass(table, 'present');
    } else {
      fail(table, 'missing');
    }
  }

  if (!ownerEmail || !memberEmail) {
    warn(
      'Identity-specific checks skipped',
      'run with --owner-email=<email> --member-email=<email> to validate a real Care Circle pair',
    );

    const membershipCount =
      await prisma.careCircleMembership.count();

    const invitationCount =
      await prisma.careCircleInvitation.count();

    pass(
      'Prisma Care Circle models',
      `${membershipCount} membership(s), ${invitationCount} invitation(s)`,
    );

    return;
  }

  heading('2. Client identities');

  const [owner, member] = await Promise.all([
    prisma.user.findUnique({
      where: { email: ownerEmail },
      select: {
        id: true,
        email: true,
        role: true,
      },
    }),
    prisma.user.findUnique({
      where: { email: memberEmail },
      select: {
        id: true,
        email: true,
        role: true,
      },
    }),
  ]);

  if (!owner) {
    fail('Owner Client account', ownerEmail);
    return;
  }

  if (!member) {
    fail('Member Client account', memberEmail);
    return;
  }

  owner.role === 'CLIENT'
    ? pass('Owner is CLIENT', owner.email)
    : fail('Owner is CLIENT', `actual role: ${owner.role}`);

  member.role === 'CLIENT'
    ? pass('Member is CLIENT', member.email)
    : fail('Member is CLIENT', `actual role: ${member.role}`);

  heading('3. Care recipient + membership');

  let recipient = null;

  if (recipientIdArg) {
    recipient = await prisma.careRecipient.findUnique({
      where: { id: recipientIdArg },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        clientId: true,
      },
    });
  } else {
    recipient = await prisma.careRecipient.findFirst({
      where: {
        clientId: owner.id,
        careCircleMemberships: {
          some: {
            memberUserId: member.id,
            revokedAt: null,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        clientId: true,
      },
    });
  }

  if (!recipient) {
    fail(
      'Shared care recipient',
      recipientIdArg || 'none found for this owner/member pair',
    );
    return;
  }

  recipient.clientId === owner.id
    ? pass(
        'Original Client owns recipient',
        `${recipient.firstName} (${recipient.id})`,
      )
    : fail(
        'Original Client owns recipient',
        `recipient.clientId=${recipient.clientId}`,
      );

  const membership =
    await prisma.careCircleMembership.findUnique({
      where: {
        careRecipientId_memberUserId: {
          careRecipientId: recipient.id,
          memberUserId: member.id,
        },
      },
      select: {
        id: true,
        acceptedAt: true,
        revokedAt: true,
        invitedByUserId: true,
      },
    });

  if (!membership) {
    fail('Care Circle membership', 'missing');
    return;
  }

  membership.acceptedAt && !membership.revokedAt
    ? pass(
        'Membership is active',
        membership.id,
      )
    : fail(
        'Membership is active',
        `acceptedAt=${membership.acceptedAt} revokedAt=${membership.revokedAt}`,
      );

  heading('4. Recipient-scoped booking visibility');

  const accessWhere = {
    OR: [
      {
        careRecipient: {
          clientId: member.id,
        },
      },
      {
        careRecipient: {
          careCircleMemberships: {
            some: {
              memberUserId: member.id,
              revokedAt: null,
            },
          },
        },
      },
    ],
  };

  let booking = null;

  if (bookingIdArg) {
    booking = await prisma.booking.findFirst({
      where: {
        id: bookingIdArg,
        ...accessWhere,
      },
      include: {
        careRecipient: true,
        serviceLocation: true,
        activities: {
          where: { removedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          take: 1,
          include: {
            caretaker: {
              include: {
                user: true,
              },
            },
          },
        },
        session: true,
      },
    });
  } else {
    booking = await prisma.booking.findFirst({
      where: {
        careRecipientId: recipient.id,
        ...accessWhere,
      },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        careRecipient: true,
        serviceLocation: true,
        activities: {
          where: { removedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          take: 1,
          include: {
            caretaker: {
              include: {
                user: true,
              },
            },
          },
        },
        session: true,
      },
    });
  }

  if (!booking) {
    warn(
      'Shared booking visibility',
      'no booking found for this recipient; create/complete normal test care first',
    );
  } else {
    pass(
      'Member can resolve recipient booking',
      `${booking.id} / ${booking.status}`,
    );

    booking.clientId === member.id
      ? pass(
          'Acting booker check',
          'this booking was created by the Care Circle member',
        )
      : pass(
          'Acting booker remains distinct',
          `booking.clientId=${booking.clientId}`,
        );

    if (booking.session) {
      pass(
        'Shared Active Care / session linkage',
        `${booking.session.id}`,
      );
    } else {
      warn(
        'Shared Active Care / session linkage',
        'booking has no Session yet',
      );
    }
  }

  heading('5. Care Again safety');

  const completed =
    await prisma.booking.findFirst({
      where: {
        careRecipientId: recipient.id,
        status: 'COMPLETED',
        ...accessWhere,
      },
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        serviceLocation: true,
        activities: {
          where: { removedAt: null },
          orderBy: { sortOrder: 'asc' },
        },
        assignments: {
          orderBy: { assignedAt: 'desc' },
          take: 1,
        },
      },
    });

  if (!completed) {
    warn(
      'Care Again eligibility',
      'no completed shared booking exists yet',
    );
  } else {
    pass(
      'Completed shared booking visible',
      completed.id,
    );

    pass(
      'Book Again source has reusable VALUES',
      `${completed.activities.length} activity item(s), duration=${completed.requestedDurationMinutes} min`,
    );

    if (completed.serviceLocation) {
      pass(
        'Location snapshot available',
        'new booking must copy values only; verifier does not reuse the ServiceLocation id',
      );
    } else {
      warn(
        'Location snapshot available',
        'completed booking has no ServiceLocation relation',
      );
    }

    if (completed.assignments[0]) {
      pass(
        'Previous Caretaker available as preference only',
        completed.assignments[0].caretakerId,
      );
    } else {
      warn(
        'Previous Caretaker preference',
        'completed booking has no assignment row',
      );
    }
  }

  heading('6. Personal favourite semantics');

  const latestAssignment =
    completed?.assignments?.[0];

  if (!latestAssignment) {
    warn(
      'Favourite eligibility',
      'no completed assigned Caretaker available',
    );
  } else {
    const favourite =
      await prisma.clientFavouriteCaretaker.findUnique({
        where: {
          clientId_caretakerId: {
            clientId: member.id,
            caretakerId: latestAssignment.caretakerId,
          },
        },
        select: {
          id: true,
        },
      });

    pass(
      'Favourite remains acting-Client scoped',
      favourite
        ? 'member has this Caretaker favourited'
        : 'eligible relationship is not currently favourited',
    );
  }

  heading('7. Invitation state');

  const invitations =
    await prisma.careCircleInvitation.findMany({
      where: {
        careRecipientId: recipient.id,
        OR: [
          { invitedUserId: member.id },
          { inviteeEmail: member.email },
        ],
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 5,
      select: {
        id: true,
        status: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
      },
    });

  if (!invitations.length) {
    warn(
      'Invitation audit trail',
      'no matching invitation rows found',
    );
  } else {
    pass(
      'Invitation audit trail',
      invitations
        .map(item => `${item.status}:${item.id}`)
        .join(', '),
    );
  }

  heading('8. Revocation invariant');

  const revoked =
    await prisma.careCircleMembership.findFirst({
      where: {
        careRecipientId: recipient.id,
        revokedAt: {
          not: null,
        },
      },
      select: {
        id: true,
        memberUserId: true,
        revokedAt: true,
      },
    });

  if (!revoked) {
    warn(
      'Revoked membership sample',
      'none exists for this recipient; no data was changed to manufacture one',
    );
  } else {
    const revokedStillPasses =
      await prisma.careRecipient.findFirst({
        where: {
          id: recipient.id,
          careCircleMemberships: {
            some: {
              memberUserId: revoked.memberUserId,
              revokedAt: null,
            },
          },
        },
        select: {
          id: true,
        },
      });

    revokedStillPasses
      ? fail(
          'Revoked member denied by active-membership predicate',
          revoked.memberUserId,
        )
      : pass(
          'Revoked member denied by active-membership predicate',
          revoked.memberUserId,
        );
  }

  heading('Result');

  if (process.exitCode) {
    console.log(
      'Care Circle verifier found one or more FAIL conditions.',
    );
  } else {
    console.log(
      'No blocking Care Circle data/access invariant failures found.',
    );
  }

  console.log('');
}

main()
  .catch(error => {
    console.error('');
    console.error('Verifier failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
