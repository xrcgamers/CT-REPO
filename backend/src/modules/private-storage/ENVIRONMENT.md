# Cloudflare R2 environment

Install:

```bash
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```

Create a **private** R2 bucket and an R2 API token restricted to that bucket.

Add:

```env
R2_ACCOUNT_ID=your_cloudflare_account_id
R2_ACCESS_KEY_ID=your_r2_access_key_id
R2_SECRET_ACCESS_KEY=your_r2_secret_access_key
R2_PRIVATE_BUCKET=caretake-private
```

Do not configure this bucket with a public custom domain.

Do not put these credentials in Expo/mobile or staff-web environment variables.
Only the NestJS backend gets them.
