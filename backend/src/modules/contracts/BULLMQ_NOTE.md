# BullMQ version note

This uses:

```ts
queue.upsertJobScheduler(...)
```

That is the current BullMQ Job Scheduler API.

Do not convert this to the older:

```ts
queue.add(..., { repeat: ... })
```

pattern when using current BullMQ releases. Legacy repeatable-job APIs were
deprecated in BullMQ 5.16 and removed in BullMQ 6.
