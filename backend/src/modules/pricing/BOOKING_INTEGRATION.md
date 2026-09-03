# Booking integration

## 1. Import PricingModule in BookingModule

```ts
import { PricingModule } from '../pricing/pricing.module';

@Module({
  imports: [
    PricingModule,
    // keep your existing MatchingModule and other imports
  ],
})
export class BookingModule {}
```

## 2. Inject PricingService into BookingService

```ts
import { PricingService } from '../pricing/pricing.service';

constructor(
  private readonly prisma: PrismaService,
  private readonly pricingService: PricingService,
  // keep your existing dependencies
) {}
```

## 3. Before the booking transaction

You already calculate:

```ts
const requestedDurationMinutes =
  dto.requestedDurationHours * 60;
```

Immediately after it, calculate the immutable quote:

```ts
const pricingQuote =
  await this.pricingService.getHourlyBookingQuote(
    requestedDurationMinutes,
  );
```

## 4. Create snapshot and booking in the SAME transaction

Use this structure for the booking create portion:

```ts
const booking =
  await this.prisma.$transaction(
    async (tx) => {
      const pricingSnapshot =
        await this.pricingService.createSnapshotFromQuote(
          tx,
          pricingQuote,
        );

      const createdBooking =
        await tx.booking.create({
          data: {
            publicCode,
            clientId: userId,
            serviceType: dto.serviceType,
            bookingMode: dto.bookingMode,
            matchingPreference,
            preferredCaretakerId:
              dto.preferredCaretakerId,
            requestedStartAt,
            requestedDurationMinutes,
            serviceLocationId:
              dto.serviceLocationId,
            specialInstructions:
              dto.notes,
            status:
              BookingStatus.SUBMITTED,

            pricingSnapshotId:
              pricingSnapshot.id,

            // Keep your careRecipient relation/field
            // exactly as it currently exists.
            careRecipientId:
              dto.careRecipientId,
          },

          // Keep your existing include block if you have one.
        });

      if (
        dto.activityNames?.length
      ) {
        await tx.bookingActivity.createMany({
          data:
            dto.activityNames.map(
              (title, index) => ({
                bookingId:
                  createdBooking.id,
                title:
                  title.trim(),
                source:
                  BookingActivitySource.CUSTOM,
                sortOrder:
                  index,
                createdById:
                  userId,
              }),
            ),
        });
      }

      return createdBooking;
    },
  );
```

Do NOT create another PricingSnapshot when a booking is matched or completed.
The snapshot represents the price agreed when the booking was submitted.
