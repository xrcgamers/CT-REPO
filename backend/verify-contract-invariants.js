const {
  PrismaClient,
} = require('@prisma/client');

const prisma =
  new PrismaClient();

function issue(
  issues,
  code,
  row,
  message,
) {
  issues.push({
    code,
    contract:
      row.contract?.publicCode ??
      row.contractId ??
      '—',

    session:
      row.id ??
      '—',

    status:
      row.status ??
      '—',

    message,
  });
}

async function main() {
  const issues = [];

  const sessions =
    await prisma.contractSession.findMany({
      include: {
        contract: {
          select: {
            id: true,
            publicCode: true,
            status: true,
            primaryCaretakerId: true,
          },
        },

        booking: {
          select: {
            id: true,
            publicCode: true,
            status: true,
          },
        },

        assignedCaretaker: {
          select: {
            id: true,
            publicCode: true,
          },
        },

        proposedReliefCaretaker: {
          select: {
            id: true,
            publicCode: true,
          },
        },
      },

      orderBy: {
        scheduledStartAt:
          'asc',
      },
    });

  const now =
    new Date();

  for (
    const row of sessions
  ) {
    // ------------------------------------------------------------------------
    // TIME CHANGE
    // ------------------------------------------------------------------------

    if (
      row.status ===
        'TIME_CHANGE_REQUESTED' &&
      !row.requestedStartAt
    ) {
      issue(
        issues,
        'TIME_CHANGE_WITHOUT_REQUESTED_START',
        row,
        'TIME_CHANGE_REQUESTED has no requestedStartAt.',
      );
    }

    if (
      row.status ===
        'TIME_CHANGE_REQUESTED' &&
      !row.timeChangePreviousStatus
    ) {
      issue(
        issues,
        'TIME_CHANGE_WITHOUT_PREVIOUS_STATUS',
        row,
        'TIME_CHANGE_REQUESTED has no previous status to restore.',
      );
    }

    if (
      row.timeChangeAcceptedAt &&
      row.timeChangeRejectedAt
    ) {
      issue(
        issues,
        'TIME_CHANGE_ACCEPTED_AND_REJECTED',
        row,
        'Both acceptedAt and rejectedAt are populated.',
      );
    }

    if (
      row.status !==
        'TIME_CHANGE_REQUESTED' &&
      row.requestedStartAt
    ) {
      issue(
        issues,
        'STALE_REQUESTED_START',
        row,
        'requestedStartAt remains populated although no time change is pending.',
      );
    }

    // ------------------------------------------------------------------------
    // RELIEF
    // ------------------------------------------------------------------------

    if (
      row.status ===
        'RELIEF_REQUESTED' &&
      !row.reliefRequestedAt
    ) {
      issue(
        issues,
        'RELIEF_REQUEST_WITHOUT_TIMESTAMP',
        row,
        'RELIEF_REQUESTED has no reliefRequestedAt.',
      );
    }

    if (
      row.status ===
        'RELIEF_MATCHING' &&
      !row.reliefRequestedAt
    ) {
      issue(
        issues,
        'RELIEF_MATCHING_WITHOUT_REQUEST',
        row,
        'RELIEF_MATCHING has no relief request timestamp.',
      );
    }

    if (
      row.reliefApprovedAt &&
      !row.isReliefCaretaker
    ) {
      issue(
        issues,
        'APPROVED_RELIEF_NOT_MARKED_RELIEF',
        row,
        'Relief was approved but isReliefCaretaker is false.',
      );
    }

    if (
      row.reliefApprovedAt &&
      !row.assignedCaretakerId
    ) {
      issue(
        issues,
        'APPROVED_RELIEF_WITHOUT_ASSIGNEE',
        row,
        'Relief was approved but no caretaker is assigned.',
      );
    }

    if (
      row.reliefApprovedAt &&
      row.proposedReliefCaretakerId
    ) {
      issue(
        issues,
        'STALE_RELIEF_PROPOSAL',
        row,
        'Relief was approved but proposedReliefCaretakerId is still populated.',
      );
    }

    // ------------------------------------------------------------------------
    // OPERATIONAL MATERIALIZATION
    // ------------------------------------------------------------------------

    if (
      row.booking &&
      [
        'TIME_CHANGE_REQUESTED',
        'RELIEF_REQUESTED',
        'RELIEF_MATCHING',
      ].includes(
        row.status,
      )
    ) {
      issue(
        issues,
        'UNRESOLVED_SESSION_MATERIALIZED',
        row,
        'An unresolved contract-session change already has an operational booking.',
      );
    }

    // ------------------------------------------------------------------------
    // TERMINAL STATES
    // ------------------------------------------------------------------------

    if (
      row.status ===
        'SERVICE_FAILURE' &&
      !row.failureReason
    ) {
      issue(
        issues,
        'SERVICE_FAILURE_WITHOUT_REASON',
        row,
        'SERVICE_FAILURE has no failureReason.',
      );
    }

    if (
      row.status ===
        'CANCELLED_BY_CLIENT' &&
      !row.clientCancelledAt
    ) {
      issue(
        issues,
        'CANCELLED_WITHOUT_TIMESTAMP',
        row,
        'Cancelled contract session has no clientCancelledAt.',
      );
    }

    // ------------------------------------------------------------------------
    // EXPIRED UNRESOLVED RELIEF
    // ------------------------------------------------------------------------

    if (
      [
        'RELIEF_REQUESTED',
        'RELIEF_MATCHING',
      ].includes(
        row.status,
      ) &&
      new Date(
        row.scheduledStartAt,
      ) <=
        now
    ) {
      issue(
        issues,
        'EXPIRED_UNRESOLVED_RELIEF',
        row,
        'Scheduled start has passed but relief is still unresolved.',
      );
    }

    // ------------------------------------------------------------------------
    // ASSIGNMENT
    // ------------------------------------------------------------------------

    if (
      [
        'SCHEDULED',
        'CLIENT_CONFIRMED',
        'CONFIRMED',
      ].includes(
        row.status,
      ) &&
      row.contract.status ===
        'ACTIVE' &&
      !row.assignedCaretakerId
    ) {
      issue(
        issues,
        'ACTIVE_SESSION_WITHOUT_CARETAKER',
        row,
        'Operationally available active-contract session has no caretaker.',
      );
    }
  }

  // ==========================================================================
  // CONTRACT-LEVEL INVARIANTS
  // ==========================================================================

  const contracts =
    await prisma.contract.findMany({
      include: {
        sessions: {
          select: {
            id: true,
            status: true,
          },
        },
      },
    });

  for (
    const contract of contracts
  ) {
    const open =
      contract.sessions.filter(
        session =>
          ![
            'COMPLETED',
            'CANCELLED_BY_CLIENT',
            'SERVICE_FAILURE',
          ].includes(
            session.status,
          ),
      );

    if (
      contract.status ===
        'COMPLETED' &&
      open.length >
        0
    ) {
      issues.push({
        code:
          'COMPLETED_CONTRACT_HAS_OPEN_SESSIONS',

        contract:
          contract.publicCode,

        session:
          '—',

        status:
          contract.status,

        message:
          `${open.length} contract session(s) are still open.`,
      });
    }
  }

  // ==========================================================================
  // ACTION NOTIFICATIONS ON TERMINAL SESSIONS
  // ==========================================================================

  const terminalIds =
    sessions
      .filter(
        row =>
          [
            'COMPLETED',
            'CANCELLED_BY_CLIENT',
            'SERVICE_FAILURE',
          ].includes(
            row.status,
          ),
      )
      .map(
        row =>
          row.id,
      );

  if (
    terminalIds.length >
      0
  ) {
    const staleNotifications =
      await prisma.notification.findMany({
        where: {
          referenceType:
            'CONTRACT_SESSION',

          referenceId: {
            in:
              terminalIds,
          },

          actionRequired:
            true,
        },

        select: {
          id: true,
          title: true,
          referenceId: true,
          userId: true,
        },
      });

    for (
      const item of
        staleNotifications
    ) {
      issues.push({
        code:
          'STALE_ACTION_NOTIFICATION',

        contract:
          '—',

        session:
          item.referenceId,

        status:
          '—',

        message:
          `Action-required notification remains open: ${item.title}`,
      });
    }
  }

  console.log('');
  console.log(
    '============================================',
  );
  console.log(
    ' CARETAKE CONTRACT INVARIANT CHECK',
  );
  console.log(
    '============================================',
  );
  console.log('');

  console.log(
    `Contracts scanned: ${contracts.length}`,
  );

  console.log(
    `Sessions scanned:  ${sessions.length}`,
  );

  console.log(
    `Issues found:      ${issues.length}`,
  );

  console.log('');

  if (
    issues.length ===
      0
  ) {
    console.log(
      'PASS — no contract invariant violations found.',
    );
  } else {
    console.table(
      issues,
    );

    process.exitCode =
      1;
  }
}

main()
  .catch(error => {
    console.error(
      error,
    );

    process.exitCode =
      1;
  })
  .finally(
    async () => {
      await prisma.$disconnect();
    },
  );