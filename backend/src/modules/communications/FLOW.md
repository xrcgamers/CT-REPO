# Communications V2

## Chat
- Booking-scoped only.
- Chat becomes available only after a CT assignment exists.
- Client/CT ownership is checked on every access.
- TEXT and QUICK_REPLY are the only mobile-authored message types.
- SYSTEM messages can only be created internally by the backend.
- No file attachments.
- While the session is active/upcoming, chat is writable.
- After completion it remains writable for 24 hours.
- After that it automatically becomes READ_ONLY.
- Conversation history remains visible.

## Notifications
- Notification table is authoritative.
- GET endpoint returns latest 100 plus unread count.
- Read/read-all endpoints are idempotent.
- Push delivery is best-effort through Expo.
- Invalid `DeviceNotRegistered` tokens deactivate the Device row.
- Push failure never rolls back the business operation.

## Device registry
- One row per user + deviceId.
- Re-register updates token/app/device metadata.
- Logout/device removal deactivates it rather than deleting history.
