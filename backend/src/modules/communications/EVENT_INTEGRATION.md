# Event integration

The module compiles and works independently. The next wiring step is to
inject `NotificationService` into existing feature modules and create
notifications at business events.

Recommended mappings:

- Matching offer -> ASSIGNMENT_OFFER to CT
- Matching accepted -> BOOKING_CONFIRMED to Client
- CT en-route -> CT_EN_ROUTE to Client
- CT arrived -> CT_ARRIVED to Client
- Session starts -> SESSION_STARTED to Client + CT
- Finish requested -> SESSION_COMPLETION_REQUESTED to Client
- Completed -> SESSION_COMPLETED to Client + CT
- Physical payment declared -> PHYSICAL_PAYMENT_DECLARED to CT
- CT confirms payment -> PHYSICAL_PAYMENT_CONFIRMED to Client
- Commission created -> COMMISSION_DUE to CT
- Commission verified paid -> COMMISSION_PAID to CT
- Complaint status change -> COMPLAINT_UPDATE
- HIGH/CRITICAL incident -> INCIDENT_ALERT to operational staff

Example:

```ts
await this.notificationService.create({
  userId: clientId,
  type: NotificationType.CT_ARRIVED,
  title: 'Your caretaker has arrived',
  body: 'Open Caretake to continue the secure session start.',
  referenceType: 'SESSION',
  referenceId: sessionId,
  actionRequired: true,
});
```

Do not send ordinary informational events as push unless they are useful
to act on. The in-app notification record remains the source of truth.
