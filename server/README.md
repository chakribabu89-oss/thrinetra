# THRINETRA API

Express + TypeScript + Prisma API starter for the THRINETRA concept.

## Endpoints

- `POST /api/auth/register` — invitation-key registration
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/activation-keys` — 30-second single-use keys
- `GET/POST/DELETE /api/contacts`
- `POST /api/sos` — verified-member server receipt with idempotent native `eventId`, optional GPS/message and SMS handoff status; not proof of delivery
- `GET /api/nearby` — consent-based, same-shift nearby matching
- `GET/POST /api/reports`, `POST /api/reports/:id/vote`, `/comments`, `/flag`
- `GET /api/officers`
- `GET /api/admin/*` — administrator-only management routes
- `GET /api/health`

## Local setup

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate deploy
npm run seed
npm run dev
```

The seed creates demo administrator/member accounts and only authorized public helplines. Replace demo credentials before any non-demo use. Named senior women officer and Internal Committee contacts must be supplied through an authorized CISF directory; none are invented.

## Security notes

- JWT status and role are checked against the database on every authenticated request, so deactivation revokes existing sessions.
- Passwords use bcrypt with cost 12.
- Nearby responses omit precise coordinates.
- Report authors are not returned to ordinary members.
- Six verified votes trigger an admin socket event and audit record, not a finding of guilt.
- Production requires stronger session management, MFA for administrators, request auditing, backups, monitoring, content moderation and a formal incident-response process.
