# Environment

Install:

```bash
npm install nodemailer
npm install -D @types/nodemailer
```

Add:

```env
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASS=your-smtp-password
SMTP_FROM=no-reply@your-domain.example

STAFF_ALLOWED_EMAIL_DOMAINS=gmail.com,outlook.com,hotmail.com,yahoo.com
```

Port 587: `SMTP_SECURE=false` and STARTTLS upgrades the connection.
Port 465: `SMTP_SECURE=true`.

Never commit SMTP credentials.
