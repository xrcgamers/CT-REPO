# Backend CORS patch

Your Nest bootstrap should allow both mobile/dev tooling and the staff web
origin.

For local development, include:

```text
http://localhost:3001
```

For production, allow only the real staff dashboard origin, for example:

```text
https://staff.caretake.ug
```

Do not use `origin: '*'` with staff authentication.
