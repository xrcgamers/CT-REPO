# Expo mobile push setup

On the Expo mobile app:

1. Install/configure `expo-notifications`.
2. Ask for notification permission at an appropriate authenticated point.
3. Obtain the Expo push token with `getExpoPushTokenAsync`.
4. POST it to:

```text
POST /api/v1/mobile/devices
```

Example body:

```json
{
  "deviceId": "local-stable-device-id",
  "platform": "android",
  "pushToken": "ExponentPushToken[...]",
  "appVersion": "1.0.0",
  "osVersion": "16",
  "deviceModel": "..."
}
```

On logout or explicit device removal:

```text
DELETE /api/v1/mobile/devices/:deviceId
```

Optional production hardening:

```env
EXPO_ACCESS_TOKEN=...
```

Enable Expo push access-token security in EAS before requiring this value.
