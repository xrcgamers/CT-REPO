# Environment variables

Add these to your backend environment.

```env
FLUTTERWAVE_SECRET_KEY=FLWSECK_TEST-...
FLUTTERWAVE_SECRET_HASH=<generate-a-long-random-secret>
FLUTTERWAVE_REDIRECT_URL=https://your-public-web-domain/payment-result
```

For production use the live Flutterwave secret key.

Configure the exact same `FLUTTERWAVE_SECRET_HASH` as your webhook
secret in the Flutterwave dashboard.

Configure Flutterwave's webhook URL as:

```text
https://YOUR_API_DOMAIN/api/v1/webhooks/flutterwave
```

Never put `FLUTTERWAVE_SECRET_KEY` or `FLUTTERWAVE_SECRET_HASH`
inside the mobile app.
