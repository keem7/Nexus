# NEXUS Security and Deployment Report

## 1. Security improvements implemented

- Restricted CORS through `ALLOWED_ORIGINS`.
- Added security headers, including CSP-compatible framing and MIME protections.
- Added authentication rate limiting for login and Google sign-in.
- Added server-side password length validation.
- Added 8-hour password and Google JWT session expiration.
- Added server-side audit logging for account creation, login, Google login, logout, and administrative log support.
- Preserved role-based authorization on protected APIs.
- Kept all AI and Google secrets server-side.

## 2. Google authentication implementation

Google Identity Services provides the browser sign-in control. The backend verifies Google ID tokens with `google-auth`, validates the configured audience, requires `email_verified`, links only to a matching account when safe, and always assigns new Google users the `customer` role.

Privileged roles cannot be assigned through the Google registration request.

## 3. Database and RLS

SQLite is retained for local development. SQLite does not provide PostgreSQL-style Row Level Security. Equivalent authorization is enforced in backend queries and role checks. A PostgreSQL deployment should add RLS policies for private tables, database roles, and migration validation before production use.

The schema includes indexes and foreign-key relationships where already defined. Google subject and email verification fields are added during startup for existing SQLite databases.

## 4. API security

Sensitive operations use JWT authentication and server-side role checks. Passwords use salted PBKDF2 hashing. ORM operations are used instead of raw SQL. Production API documentation is disabled. Swagger remains enabled only outside production. Generic HTTP 4xx/5xx behavior avoids exposing stack traces.

## 5. GitHub and environment protection

`.env`, `.env.*`, and local secret files are ignored while `.env.example` is retained with placeholders. No real Gemini or Google credential was written into source. The repository currently has no commits, so no existing Git credential history was found. Any previously copied credentials outside source control should still be revoked if considered exposed.

## 6. File storage and payment security

No upload or payment implementation exists in the current project. File upload and payment gateway requirements remain manual implementation work before production. Raw card data must not be added. A future payment integration must use gateway verification and signed webhooks.

## 7. Tests performed

- Frontend production build passed.
- Backend Python compilation passed.
- `npm audit --omit=dev` passed with zero vulnerabilities.
- `python -m pip check` passed.
- Password login and `/api/me` authentication passed.
- Anonymous access to `/api/admin/stats` returned 401.
- Registration with a short password returned 422.
- Google sign-in with no configured client returned 503 with a clear setup message.
- Google credential verification was not completed with real OAuth credentials.
- AI integration was not retested in this security pass.

## 8. Remaining vulnerabilities or limitations

**High**
- Google OAuth and production PostgreSQL RLS cannot be marked complete until Google credentials and a production database are configured and tested.
- SQLite is not suitable for the RLS-style isolation used by a multi-tenant commercial deployment.

**Medium**
- JWT logout is currently session expiration-based rather than server-maintained token revocation.
- No upload subsystem or secure private-file storage is implemented.
- No production payment provider or webhook verification is implemented.
- The in-memory auth and AI usage limits reset on restart and are not distributed.
- Password reset and email verification flows need dedicated implementation.

**Low**
- No external dependency vulnerability scanning was performed for Python packages beyond `pip check`.
- Security events should be sent to durable centralized monitoring in production.

**Informational**
- Development credentials are documented as demo credentials only and must never be deployed unchanged.

## 9. Manual configuration required

- Create a Google Cloud OAuth 2.0 web client.
- Set `GOOGLE_CLIENT_ID` in the backend.
- Set `VITE_GOOGLE_CLIENT_ID` to the same public client ID in the frontend.
- Add exact frontend origins to Google authorized JavaScript origins.
- Set a strong `JWT_SECRET`.
- Set `ALLOWED_ORIGINS` to exact production HTTPS origins.
- Set `ENVIRONMENT=production`.
- Set `DATABASE_URL` to PostgreSQL.
- Set `GEMINI_API_KEY` in the backend secret manager.
- Provision HTTPS, backups, monitoring, migrations, and deployment secrets.

## 10. Production deployment checklist

- [ ] Google OAuth test succeeds with real credentials.
- [ ] HTTPS and HSTS are enforced.
- [ ] PostgreSQL RLS policies are implemented and tested for all private tables.
- [ ] Production CORS is restricted.
- [ ] Development and demo users are removed or disabled.
- [ ] Secrets are stored outside source control.
- [ ] API and payment webhooks use durable rate limiting and signature checks.
- [ ] Upload storage and private signed URLs are implemented.
- [ ] Database migrations and restore procedures are tested.
- [ ] Security logs are retained and access-controlled.
- [ ] Dependencies are re-scanned before release.
