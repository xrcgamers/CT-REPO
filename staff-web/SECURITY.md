# Staff web security notes

V1:
- mandatory backend MFA remains authoritative
- permission-aware navigation is UX only; backend guards remain authoritative
- no secrets are embedded in the frontend
- JWT is held in sessionStorage only
- 401 clears the local staff session and redirects to login
- all high-risk writes remain backend-audited

Before production:
1. migrate access/refresh tokens to HttpOnly + Secure + SameSite cookies
2. add Content-Security-Policy
3. set strict production CORS allowlist
4. configure staff subdomain separately from public/mobile API
5. add idle session timeout + reauthentication for high-risk changes
6. add CSRF protection if cookie-based auth is adopted
