# Initial V2 pricing policy

Your fresh database must contain one ACTIVE pricing policy before a Client can create/quote a booking.

The intended initial values are:

- currency: UGX
- standardHourlyRate: 7000
- minimumBookingMinutes: 60
- threeDayWeeklyRate: 110000
- fiveDayWeeklyRate: 150000
- contractMinimumDailyMinutes: 240
- normalPaidDailyMinutes: 480
- freeDailyThresholdMinutes: 540
- version: 1
- status: ACTIVE

During development you can call:

```ts
await pricingService.createInitialPolicy('<ADMIN-OR-BOOTSTRAP-ID>');
```

Later, the staff pricing API will replace this bootstrap step.
