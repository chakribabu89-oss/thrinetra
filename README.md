# THRINETRA

**Her safety. Her network. Her strength.**

A complete mobile-first safety network for CISF women personnel, with a responsive website, persistent member accounts, API-backed safety features and a native Kotlin/Android client.

> Concept project only. Not affiliated with, approved by or endorsed by CISF. Some web safety actions remain demonstrations; native Android SOS uses real SMS but cannot confirm receipt. The signed test APK has not passed physical-device testing and is not a production emergency service.

## What is included

- Responsive public website with product story, safety principles, technology, FAQ and install flow
- Complete app-like mobile experience with persistent login and 14 interactive screens
- Native Android SOS with trusted-contact SMS and location link, continuous offline voice commands, real opt-in nearby shift network
- Native protection status and full native Safety / SOS / Voice Commands screens (no simulated status-bar ribbon)
- Deduplicated trusted contacts (maximum four); a database constraint prevents repeated seed/API entries
- Anonymous Red Flag Board with voting, comments, flags and six-vote escalation
- Senior women officer directory with complaint categories
- Profile with server-saved shift selection and 30-second single-use activation keys
- Admin dashboard demo with members, reports, invitation ledger and officer management
- PWA manifest and service worker
- Express + TypeScript + Prisma API starter
- Render deployment blueprint and free-hosting guide
- Native Kotlin/Java Android test APK with direct, Gradle-free build and continuous offline Vosk voice recognition
- Exact permissions, physical-device drills, production secrets and deployment guidance

## Quick start

```bash
npm install
npm run dev
```

Open the local URL. Explore `/app/home` or `/admin`.

### API

```bash
cd server
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate dev --name init
npm run seed
npm run dev
```

### Native Android test APK

```bash
export ANDROID_HOME="$HOME/.cache/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
./android-native/build-apk.sh
```

The signed test build is written to `build/THRINETRA-0.2.20-debug.apk` and linked from the website's **Download app** dialog. Its Kotlin launcher opens the complete responsive THRINETRA client at authentication (or the saved member session), while the native Java safety core provides continuous offline Vosk recognition, synced trusted contacts, persistent login, SOS, permissions, SMS/GPS, retries and the home-screen widget. Version 0.2.20 uses the new Render service and GitHub-hosted APK. It keeps the native SOS button hidden until sign-in, moves all required permission setup into the single SOS Protection toggle, improves push-token and notification readiness status, and uses the correct media-playback foreground-service type for incoming-call ringing. Actual network failures still show a connection-error message and retry action. The direct build uses Android build tools and Kotlin without Gradle; Firebase Messaging and its required AndroidX runtime jars are vendored outside the saved workspace. The APK is about 65 MB because it bundles the English model, Firebase Messaging and ARM native libraries. See [THRINETRA_BUILD_GUIDE.md](./THRINETRA_BUILD_GUIDE.md) before installing or testing it.

### Demo registration key

```text
THRIN-2026
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite frontend |
| `npm run build` | Type-check and build the frontend |
| `npm run preview` | Preview the production frontend |
| `npm --prefix server run dev` | Start the API in watch mode |
| `npm --prefix server run build` | Build the API |
| `npm --prefix server run typecheck` | Type-check the API |

## Free hosting

See [THRINETRA_BUILD_GUIDE.md](./THRINETRA_BUILD_GUIDE.md).

Deployment setup:

1. One Render Web Service runs the built website, Express API and Socket.IO
2. Neon or Supabase managed PostgreSQL
3. HTTPS on the service

Free tiers are appropriate for prototypes, not unmonitored safety-critical production.

## Design system

- CISF navy: `#071A33`
- Deep navy: `#04101F`
- Metallic gold: `#D4AF37`
- Emergency red: `#E63946`
- Success green: `#22C55E`
- Muted blue-grey: `#93A5BE`

The trinetra-eye emblem, professional officer imagery and gold/navy palette follow the supplied mockups.

## Important safety note

A real release must be tested as a safety application. Real-device testing is required for SMS delivery, location accuracy, locked-screen behaviour, battery restrictions, account security and escalation delivery. No app can guarantee delivery when neither mobile data nor cellular SMS is available.
