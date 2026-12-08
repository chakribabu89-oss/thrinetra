# THRINETRA

**Her safety. Her network. Her strength.**

A high-end, mobile-first safety-network concept for CISF women personnel, built from the supplied project workflow and visual theme.

> Concept project only. Not affiliated with, approved by or endorsed by CISF. Web demo emergency actions are simulated. A signed native Android test APK is included, but it has not passed physical-device testing and is not a production emergency service.

## What is included

- Responsive public website with product story, safety principles, technology, FAQ and install flow
- Complete app-like mobile prototype with 14 interactive screens
- SOS simulation, trusted contacts, custom voice phrases, nearby shift network and WebRTC call UI
- Anonymous Red Flag Board with voting, comments, flags and six-vote escalation
- Senior women officer directory with complaint categories
- Profile, shift selection and 30-second single-use activation key demo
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

The signed test build is written to `public/downloads/THRINETRA-0.2.3-debug.apk` and linked from the website's **Download app** dialog. Its Kotlin launcher opens the complete responsive THRINETRA client, while the native Java safety core provides continuous offline Vosk recognition, SOS, permissions, SMS/GPS, retries and the home-screen widget. The direct build uses Android build tools and Kotlin, with no Gradle or AndroidX. The APK is about 63 MB because it bundles the English model and ARM native libraries. See [THRINETRA_BUILD_GUIDE.md](./THRINETRA_BUILD_GUIDE.md) before installing or testing it.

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

Recommended development setup:

1. Render Static Site for the frontend
2. Render Web Service for the API
3. Neon or Supabase free PostgreSQL
4. HTTPS on every service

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
