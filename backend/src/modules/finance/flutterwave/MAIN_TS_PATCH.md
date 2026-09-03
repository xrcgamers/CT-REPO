# Required main.ts change for secure Flutterwave webhooks

Flutterwave's current webhook signature is calculated over the raw,
unparsed HTTP body.

Change your Nest bootstrap creation from:

```ts
const app =
  await NestFactory.create(
    AppModule,
  );
```

to:

```ts
const app =
  await NestFactory.create(
    AppModule,
    {
      rawBody: true,
    },
  );
```

Keep your existing Helmet, compression, CORS, ValidationPipe,
Swagger, global prefix, and listen configuration unchanged.

Do NOT set `bodyParser: false`.
