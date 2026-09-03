import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const PUBLIC_CODES = [
  'BK-008060',
  'BK-0C3AEE',
  'BK-E7FAB7',
  'BK-52A984',
  'BK-25AF97',
  'BK-260DE6',
  'BK-C009BF',
  'BK-92A599',
  'BK-0BC327',
  'BK-73E572',
] as const;

async function main() {
  const bookings = await prisma.booking.findMany({
    where: { publicCode: { in: [...PUBLIC_CODES] } },
    select: {
      id: true,
      publicCode: true,
      status: true,
      pricingSnapshotId: true,
    },
    orderBy: { createdAt: 'asc' },
  });

  console.log('\nBookings found:');
  console.table(bookings);

  const found = new Set(bookings.map((b) => b.publicCode));
  const missing = PUBLIC_CODES.filter((code) => !found.has(code));

  if (missing.length) {
    console.log('\nNot found:', missing.join(', '));
  }

  if (!bookings.length) {
    console.log('\nNothing to delete.');
    return;
  }

  const bookingIds = bookings.map((b) => b.id);
  const pricingSnapshotIds = bookings
    .map((b) => b.pricingSnapshotId)
    .filter((id): id is string => Boolean(id));

  const result = await prisma.$transaction(async (tx) => {
    // Booking-owned matching/session/journey/activity/chat/location
    // records cascade according to the current schema.
    // Complaint/Incident/PhysicalPayment booking links use SetNull.
    const deletedBookings = await tx.booking.deleteMany({
      where: { id: { in: bookingIds } },
    });

    let deletedPricingSnapshots = 0;

    // Booking points to PricingSnapshot, so snapshots are removed
    // separately after the bookings have been deleted.
    if (pricingSnapshotIds.length) {
      const deleted = await tx.pricingSnapshot.deleteMany({
        where: { id: { in: pricingSnapshotIds } },
      });
      deletedPricingSnapshots = deleted.count;
    }

    return {
      deletedBookings: deletedBookings.count,
      deletedPricingSnapshots,
    };
  });

  console.log('\nCleanup complete.');
  console.log(`Deleted bookings: ${result.deletedBookings}`);
  console.log(
    `Deleted pricing snapshots: ${result.deletedPricingSnapshots}`,
  );
  console.log('No other booking public codes were targeted.');
}

main()
  .catch((error) => {
    console.error('\nCleanup failed.');
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
