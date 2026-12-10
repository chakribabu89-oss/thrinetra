# THRINETRA — Build, Permission, Hosting & Release Guide

THRINETRA is a concept safety network for CISF women personnel. This repository contains the complete responsive web application, an Express/PostgreSQL API, and a signed native Android **test APK** with the full web experience plus the native safety-critical core.

> **Status:** the APK builds and its signature, manifest, native libraries and 16 KB alignment are validated. The constrained Vosk grammar recognized “Help Help Help” and “Please help me” in host audio tests and rejected a normal sentence containing “help”. No physical phone was attached to this workspace, so SMS, GPS, locked-screen behaviour and OEM battery restrictions still require real-device drills. This is not an official CISF application and must not be represented as a production emergency service.

## 1. What is implemented

| Layer | Delivered |
|---|---|
| Public website | Instructions, safety rules, privacy/terms, verified public contacts and actual APK download |
| Web prototype | Invitation demo, profile, shifts, contacts, SOS simulation, real opt-in nearby network, Red Flag Board, officer/public-contact directory and admin dashboard |
| PWA | Installable app-like shell; it cannot replace native SMS or background microphone access |
| API | Express, TypeScript, JWT, bcrypt, Zod, Socket.IO and Prisma/PostgreSQL models |
| Native Android test APK | Kotlin/Java full-client launcher and safety core: consent onboarding, exact runtime permissions, continuous offline Vosk voice recognition, GPS link, direct SMS to up to four contacts, backend receipt queue, full-screen warning, 112 dialer and home-screen widget |
| Hosting | Render Blueprint plus GitHub and managed PostgreSQL instructions |

The original workflow named Kotlin/Jetpack Compose. This test APK uses a **Kotlin full-client launcher plus a framework-only Java/XML safety core** with a direct `aapt2 → javac/kotlinc → d8 → zipalign → apksigner` build. That removes Gradle/Compose/AndroidX downloads and fixes the repeated Gradle cache failures. The complete responsive web client runs in the native WebView, while SOS and voice protection remain native. The APK is about 63 MB because it bundles Vosk, JNA, ARM native libraries and the offline English model.

## 2. Web prototype

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Routes:

- `/` — public website and APK download
- `/login`, `/register` — onboarding screens
- `/app/home`, `/app/contacts`, `/app/safety` — app prototype
- `/app/nearby`, `/app/reports`, `/app/officers` — network and support concepts
- `/admin` — admin dashboard demo

Demo registration key: `THRIN-2026`.

Demo actions use browser storage. They do not send real SMS, emergency alerts or official complaints.

## 3. API and database

Requirements: Node.js 20+, PostgreSQL 14+.

```bash
cd server
npm install
cp .env.example .env
npx prisma generate
npx prisma migrate deploy
npm run seed
npm run dev
```

A complete baseline migration is committed under `server/prisma/migrations/20261207000000_init`; it includes the native SOS receipt fields. Use `migrate deploy` for repeatable staging/production setup.

Health check:

```text
GET /api/health
```

`POST /api/sos` accepts the native payload:

```json
{
  "eventId": "a UUID generated on the device",
  "triggeredAt": "2026-12-07T04:17:00Z",
  "message": "THRINETRA SOS ...",
  "triggerSource": "voice",
  "latitude": 28.6139,
  "longitude": 77.2090,
  "accuracy": 18.0,
  "smsHandedToCarrier": true
}
```

`eventId` makes retries idempotent. A server response means **server receipt only**. It does not prove that a trusted contact or any authority received or read an alert. The server never claims otherwise.

## 4. Build the native Android test APK

Requirements:

- JDK 17+ with `javac`
- Android SDK Platform 35 and Build Tools 35.0.0
- Kotlin compiler 2.x (`kotlinc`)
- `zip`, `unzip`, `sha256sum` and `keytool`
- Bash

Keep the SDK, Kotlin compiler and build intermediates outside the saved workspace:

```bash
export ANDROID_HOME="$HOME/.cache/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export KOTLIN_HOME="$HOME/.cache/kotlin-compiler"
./android-native/build-apk.sh
```

Output:

```text
build/THRINETRA-0.2.20-debug.apk
```

The script compiles the Kotlin full-client launcher and the framework-only Java safety core directly with `aapt2`, `kotlinc`, `javac`, `d8`, `zipalign` and `apksigner`. It uses no Gradle or Compose. Firebase Messaging and the small AndroidX runtime it requires are vendored outside the saved workspace, so the APK build does not resolve network dependencies. Default build intermediates are written to:

```text
$HOME/.cache/thrinetra-native-build
```

To point the app at another HTTPS API:

```bash
THRINETRA_API_URL="https://your-api.example.com/api" ./android-native/build-apk.sh
```

`BuildConfig.API_BASE_URL` and `FirebaseConfig` are generated at build time. For FCM, place the Firebase Android configuration at `/var/tmp/thrinetra-heavy/firebase/google-services.json` (or set `THRINETRA_FIREBASE_DIR`) and keep the resolved dependency manifest at `firebase-deps.json` in the same directory. Regenerate the pinned dependency manifest with `python3 android-native/scripts/fetch-firebase-deps.py` when setting up a new build machine. The Android package name must be `com.thrinetra.safety`. Do not put passwords, JWT secrets, database credentials or the Firebase server private key in the APK.

### Closed/locked-phone incoming calls

Version 0.2.20 registers the installed Android app for Firebase Cloud Messaging after sign-in and retries registration when the app process is started by FCM or boot. Token registration network work runs off the Android main thread. The API sends a small high-priority data message when an eligible same-shift nearby member starts a call; the WebRTC offer is deliberately fetched afterward from the authenticated incoming-call endpoint so the FCM payload stays below its 4 KB limit. A foreground incoming-call service keeps the CallStyle notification, looping ringtone, vibration and CPU wake lock alive after the FCM service closes, including when the app task is removed. The ringing service uses Android’s media-playback foreground-service type because it does not use the microphone; this avoids background microphone-service restrictions on modern Android. Android shows a full-screen incoming-call screen where the OS permits it, with the caller's name and initials avatar plus Answer/Reject actions. Answer opens the WebView call screen; Reject updates the server without opening the app. Calls that time out are recorded as missed and appear in **Nearby → Call history** and **More → Call history**.

Version 0.2.20 removes permission prompts from Home and Nearby. Open the red **SOS** button and switch **Protection** on once: the app requests microphone, precise/background location, SMS and notifications together, then guides through full-screen-intent and battery settings. The SOS screen shows whether this phone’s push token is registered with the server and includes **Test notification on this phone** to separate a local notification/channel problem from an FCM delivery problem. The administrator notification centre lists the member accounts that currently have active app devices; Firebase acceptance is not proof that a phone displayed a notification.

The server requires `FCM_SERVICE_ACCOUNT_JSON` or `FCM_SERVICE_ACCOUNT_BASE64` in its private environment. Without it, the app still builds and in-app calling still works, but closed-app push delivery is disabled. FCM delivery can be delayed or blocked by force-stop, Doze, OEM battery controls, missing Google Play services or Android's full-screen-intent policy; physical-device testing is mandatory.

The administrator workspace can generate single-use access codes with a chosen validity period and send an official THRINETRA notification to every active installed app. Broadcast notifications use the THRINETRA icon, the administrator's title and description, and a dedicated update notification channel. Delivery still depends on each device's notification permission and OEM battery policy.

### Debug signing limitation

The included APK is signed with a locally generated **debug key** stored at `$HOME/.cache/thrinetra-debug.keystore` so repeated 0.2.20 test builds can update the installed app. It is suitable for controlled testing only. The original debug keystore was lost during workspace cleanup, so 0.2.20 uses the same replacement certificate as 0.2.8 (`64471050bd79e81eae1fba71c597c10ae64451b0d4a2a143b2d613ffc9d56c59`). **Uninstall 0.2.4 or earlier once before installing 0.2.20**; otherwise Android rejects the update with “App not installed.” Uninstalling clears local Android settings and contacts, but does not delete the web account. A release must use a protected release keystore, a unique application ID, versioning, reproducible build records and an approved signing process. Never commit the release keystore or its passwords.

Version 0.2.20 is explicitly signed with APK Signature Schemes v2 and v3 and sets `android:extractNativeLibs="true"` for broader OEM installer compatibility. Its SHA-256 is `2d561dfa698f8eb2ed8548ddfed4e927964a3d04c597c2fad03023f34482ab00` and its size is 65,596,863 bytes. A download on the phone must report that same size; a different size indicates a truncated or altered download.

## 5. Install on a physical Android device

1. Copy `THRINETRA-0.2.20-debug.apk` to the phone, or connect it with USB debugging.
2. Open the APK. Android may require **Allow from this source** for the browser or file manager used.
3. Install it. This is a direct test build, not a Google Play release.
4. Open THRINETRA. The app starts at the login/create-account screen, not the public website. The floating **SOS** button stays hidden until sign-in. After authentication, the complete home and inner screens load and your saved trusted contacts sync to Android.
5. Open the native **SOS** button and switch **Protection** on. This is the single entry point for permission setup.
6. Allow microphone, precise/background location, SMS and notifications when Android presents the combined setup flow.
7. For location, select **Allow all the time** when Android presents the separate background-location choice.
8. Review the full-screen-intent and battery-optimisation guidance, then use **Test notification on this phone** to confirm local alerts.
9. On Xiaomi/Redmi, Oppo, Vivo, Huawei, Samsung and other OEMs, also enable **Auto-start**, allow background activity, and lock THRINETRA in Recents where required.
10. Add the widget: **Add home-screen widget** → confirm, or long-press the home screen → Widgets → THRINETRA.
11. Run the drills in section 8 before relying on it.

Example USB install:

```bash
adb install -r build/THRINETRA-0.2.20-debug.apk
adb shell am start -n com.thrinetra.safety/.MainActivity
```

Do not use a production/personal emergency contact for the first drill. Use consenting test recipients.

### Startup loader removed in 0.2.8

Version 0.2.8 removes the loading spinner/panel shown while the Android WebView starts. The WebView is visible immediately, and the connection overlay stays hidden unless a real main-page network or HTTP error occurs. Install 0.2.8 over 0.2.7; no uninstall is needed.

### Touch controls fixed in 0.2.8

Version 0.2.8 removes the entire loading overlay after the WebView finishes loading. In 0.2.5/0.2.6 an invisible overlay could remain on top and block touches even though the page looked normal. Install 0.2.8 over 0.2.6; no uninstall is needed because both use the same signing key.

### Real nearby location matching

The Nearby screen does not use dummy people or a fixed map centre. A verified member must enable shift availability and grant location permission. The browser/Android WebView supplies the real device coordinates, the API stores them until the member turns availability off, and the server returns real opted-in verified members on the same shift within 1, 2 or 5 km in any state. Location is captured once when availability is enabled or when the member taps Refresh; it is not tracked continuously. Exact member coordinates are never returned.

The Nearby map is a privacy-preserving schematic centred on the member's shared location. The API returns each colleague's distance and bearing, not their precise coordinates, and the client places real markers from those values. The list and map include working audio-call and directions actions. Audio calls use Socket.IO signalling and WebRTC with DTLS-SRTP; no phone number is exposed, the recipient must answer, and the caller needs microphone permission. Outgoing calls play a repeating ringback tone while ringing, a soft connecting tone while WebRTC is being established, and a distinct disconnected tone when the call ends or fails. The call screen shows a live minutes-and-seconds timer from the moment audio connects and freezes it when the call ends. The local microphone track is kept live when the peer connection is created, and the remote audio element is explicitly played; this prevents a call from showing “connected” while sending an already-stopped microphone track. On Android 0.2.20+, the native Vosk listener is paused before WebRTC opens the microphone and resumes after the call, preventing the offline voice service from holding the microphone. The WebView grants only `RESOURCE_AUDIO_CAPTURE` for the trusted THRINETRA origin, even if Chromium also asks for unrelated web resources; this avoids a combined-request denial that could appear as a blocked microphone despite Android permission being granted. Directions open the nearest station when it is close enough, otherwise an approximate area rounded to about 100 metres. A production deployment behind restrictive NAT may require a TURN server.

The profile shift selector is saved through `PATCH /api/auth/me`. Nearby queries always compare the saved server-side shift, so changing from B Shift to A Shift immediately stops showing B Shift colleagues. Location or shift changes emit a live `nearby:changed` event so open Nearby screens refresh without a manual reload.

The supplied GISCARTA station export contains 274 EPSG:3857 points. It was converted to WGS84 and normalised to 257 unique Delhi/NCR station names in `server/src/data/delhiMetroStations.json`. Nearest-station matching uses haversine distance and returns no station outside the Delhi/NCR coverage bounds, so a Hyderabad location is not mislabelled as a Delhi station. The export has no authoritative line membership or entrance-level coordinates, so station matching is approximate and manual station confirmation may still be needed.

### Black screen or “Couldn’t connect”

The Android client loads the responsive web app from Render, so it needs internet access even though native SOS can still send SMS. Version 0.2.20 retains the direct WebView startup with no startup loader overlay. An explicit connection-error screen and retry action appear only after an actual main-page network or HTTP failure.

If an older APK stays black, first open `https://thrinetra-migw.onrender.com` in the phone browser. If that also fails, check mobile data/Wi-Fi, VPN, airplane mode and the phone date/time. If the browser works, force-stop THRINETRA and reopen it, then tap **RETRY** on 0.2.20. Do not treat a loading failure as an SOS confirmation; use the phone dialer or a tested native SMS path in a real emergency.

## 6. Exact Android permissions

Sensitive permissions are requested at runtime with a rationale. Normal permissions are declared in the manifest and granted at install time.

| Permission | Type | Why it is needed / limitation |
|---|---|---|
| `RECORD_AUDIO` | Runtime dangerous | Continuous on-device Vosk recognition while protection is enabled, plus WebRTC nearby audio calls after the member taps Call. Recognition audio stays on the device; call audio is encrypted peer-to-peer and is not recorded or uploaded to the THRINETRA server. |
| `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION` | Runtime dangerous | Attach a fresh or last-known Google Maps link to SOS and power Nearby matching when the member enables availability or taps Refresh. There is no continuous or background location upload. |
| `ACCESS_BACKGROUND_LOCATION` | Separate runtime/settings flow on Android 10+ | Allows location access while the phone is locked. User must choose **Allow all the time**. |
| `SEND_SMS` | Runtime dangerous, policy-restricted | Send SOS directly to trusted contacts without internet. Google Play generally restricts this permission; direct APK/enterprise distribution and carrier behaviour must be reviewed. |
| `POST_NOTIFICATIONS` | Runtime on Android 13+ | Required for the ongoing foreground-service notification, emergency warning and closed/locked-phone incoming-call alerts. |
| `FOREGROUND_SERVICE` | Normal | Run the visible safety listener. |
| `FOREGROUND_SERVICE_MICROPHONE` | Normal / Android 14+ | Declare microphone foreground-service use. |
| `FOREGROUND_SERVICE_LOCATION` | Normal / Android 14+ | Declare location foreground-service use while the safety listener is active. |
| `INTERNET`, `ACCESS_NETWORK_STATE` | Normal | Optional backend SOS receipt and network status. SMS remains the offline path. |
| `RECEIVE_BOOT_COMPLETED` | Normal | Best-effort listener restart after reboot. Android/OEM policy may still block it. |
| `WAKE_LOCK` | Normal | Keep recognition alive while the foreground listener is active. This has a battery cost. |
| `VIBRATE` | Normal | Emergency warning and incoming-call vibration. |
| `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` | Special settings flow | Ask the user to exempt THRINETRA from battery optimisation. Not a silent bypass. |
| `USE_FULL_SCREEN_INTENT` | Normal with Android 14+ behaviour restriction | Request a full-screen warning. Android may deny full-screen intent to apps that are not approved alarms/calling apps; the notification fallback remains. |

Not requested: camera, contacts access, read SMS, call log, `CALL_PHONE`, or background continuous location upload. The 112 button uses `ACTION_DIAL`; the user confirms the call.

## 7. Voice trigger, SOS and battery behaviour

### Current design

- The app runs a foreground microphone service with an ongoing low-priority notification and a partial wake lock.
- It uses the bundled **Vosk 0.3.75** engine and **small English 0.15** model for continuous on-device recognition. There is no system `SpeechRecognizer` session to restart between phrases and no network dependency for hearing the command.
- The configured phrase is compiled into a constrained grammar, which reduces false positives. “Help Help Help” is the default; the web Voice Commands screen can replace it through the native bridge.
- The same native bridge syncs the signed-in member, access token and up to four unique trusted contacts from the web app into Android. Changing the account clears the previous account's contacts and queued receipts.
- The model is extracted once into private app storage. Audio is streamed directly to the recognizer and is not written to disk or uploaded.
- When the phrase matches, the service suppresses duplicates for 30 seconds, briefly resets the recognizer, dispatches SOS directly, then tries to open the warning activity and show a high-priority notification.
- SOS uses a cached fix only when it is less than two minutes old; otherwise it requests a fresh GPS/network fix for up to 20 seconds, then sends SMS with the current Maps link to up to four trusted contacts.
- Inside the Android app, the web SOS button invokes the native SOS dispatcher, so the same synced contacts, fresh location, SMS and backend queue are used. In an ordinary browser, the web app can record only the server receipt.
- The SMS includes the member-entered name, a Maps link when available, trigger time and a request to reply.
- Duplicate triggers are suppressed for 30 seconds.
- A durable per-member local queue retries server receipts. SMS is **never automatically re-sent** by the retry worker, avoiding duplicate panic messages; queued receipts are never posted under another member's account.
- Manual and widget SOS open a confirmation screen. Voice SOS is automatic after recognition.
- The widget shows protection status, opens controls and exposes SOS.

### Persistent member session

- Member access tokens, rotating refresh tokens and the cached member profile are stored in WebView `localStorage`, not `sessionStorage`, so closing and reopening the app does not sign the member out.
- Login and registration issue a one-year refresh token. Only its SHA-256 hash is stored in PostgreSQL.
- Refreshing rotates the refresh token and revokes the old one. Reusing a revoked token is rejected.
- Logout revokes the refresh token and clears the WebView session plus the native member token/contact handoff.
- A network or server outage does not delete the saved session; the app retries instead of showing a false logout.

### Honest limitations

No Android app can promise literal uninterrupted 24/7 microphone listening, 100% phrase detection or zero battery use. Doze, OEM battery managers, force-stop, revoked permissions, reboot, thermal limits, another app capturing the microphone and manufacturer restrictions can still interrupt it. Continuous Vosk recognition has a real battery cost. Disable battery optimisation, enable Auto-start where required, and test every supported device. On Android 15+, a microphone foreground service started from `BOOT_COMPLETED` is restricted; after a reboot the user may need to open THRINETRA once before re-enabling protection.

The current implementation removes the stop/start recognizer loop and works offline, but it remains a best-effort safety feature rather than a guaranteed hotword detector. A dedicated low-power always-on DSP/Porcupine design can reduce battery use, but requires an access key, supported custom wake-word assets and device-specific validation.

## 8. Mandatory physical-device drills

Use consenting test recipients and record results for every supported device/OS/carrier:

1. **Fresh install:** verify every permission prompt and denied-permission recovery.
2. **Voice:** say the phrase with the screen off and locked; verify SMS and warning behaviour.
3. **False positives:** play the phrase from TV/radio and verify the 30-second duplicate guard.
4. **SMS:** verify actual receipt on different carriers; distinguish “handed to carrier” from “received”.
5. **No data + SMS:** enable airplane mode with cellular/SMS available where supported and test delivery.
6. **No data + no SMS:** verify the app clearly cannot deliver and still offers 112.
7. **GPS:** test outdoors, indoors, underground, at interchanges and with location disabled.
8. **Background location:** revoke it and verify the UI warns rather than claiming protection.
9. **Battery/OEM:** reboot, force-stop, enable battery saver, lock the app and leave the phone idle.
10. **Recognition failure:** test in airplane mode, with another microphone app active, after permission revocation and after reboot; verify offline operation, recovery or an honest stopped state.
11. **Backend:** test token expiry, invalid token, lost response and idempotent retry.
12. **Widget:** add, resize, tap SOS, confirm and close safely.
13. **112:** verify the dialer opens with `112` and does not place the call automatically.
14. **Privacy:** confirm no audio files are created and no location is sent unless the user triggers SOS or enables the Nearby screen with a valid member session. Nearby responses must not expose another member’s exact coordinates.
15. **Nearby:** with two verified accounts on the same saved shift, enable availability on both and confirm the map marker, distance, audio call/answer/end flow and directions. Change one account to another shift and confirm the colleague disappears. Repeat on Android to verify the WebView microphone prompt.

## 9. Official contacts and named officers

Only authorized public contacts are included:

- Emergency: **112**
- CISF Unit DMRC 24×7 helpline: **155655**
- DMRC 24×7 helpline: **155370**
- Women Helpline: **1091**
- Delhi Police Metro: **1511**
- CISF HQ public feedback/PRO: **dcpro@cisf.gov.in**

Sources:

- DMRC official contact list: <https://backend.delhimetrorail.com/documents/1039/Important_Contacts_and_Links_25_june_2021.pdf>
- CISF official X post confirming Metro helplines: <https://x.com/CISFHQrs/status/1141247088757313538>
- CISF official public feedback page: <https://www.cisf.gov.in/feedback_hindi.php>

No authorized source was found for named senior women CISF officers' mobile numbers or Internal Committee emails. Those fields are intentionally **not invented**. An authorized CISF administrator must supply, verify and maintain them before launch. Re-verify all public numbers and source dates immediately before release.

## 10. Production database requirements

For development, Render/Neon/Supabase free tiers are acceptable. For production:

- Managed PostgreSQL 14+ with automated encrypted backups and point-in-time recovery.
- A private database network/VPC where available; TLS required.
- Separate development, staging and production databases.
- Least-privilege database users; never use the owner/superuser for the app.
- Connection pooling appropriate for the hosting plan.
- Migration command in a controlled deployment job: `npx prisma migrate deploy`.
- Tested restore procedure, retention policy and monitored disk/connection usage.
- Audit-log retention and access controls appropriate to safety reports.
- Documented incident response, breach notification and data-deletion process.

Free tiers can pause, evict or limit connections. They are not sufficient for unmonitored safety-critical production.

## 11. Keys, secrets and GitHub setup

Required secrets/configuration:

| Name | Where | Purpose |
|---|---|---|
| `DATABASE_URL` | API secret | PostgreSQL connection string; include TLS parameters required by provider |
| `JWT_SECRET` | API secret | At least 32 random bytes; rotate with a deliberate session-revocation plan |
| `JWT_EXPIRES_IN` | API environment | Current default `7d`; the one-year refresh session rotates and can be revoked. Set a shorter access-token lifetime for production if required. |
| `CLIENT_ORIGIN` | API environment | Exact HTTPS frontend origin |
| `FCM_SERVICE_ACCOUNT_JSON` or `FCM_SERVICE_ACCOUNT_BASE64` | API secret | Firebase Admin service-account JSON for high-priority nearby-call pushes. Prefer Base64 when the JSON contains newlines. Never commit it. |
| `VITE_API_URL` | Frontend build environment | Public API URL ending in `/api`; never a secret |
| `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` | Optional frontend build environment | Test TURN relay configuration for WebRTC. Values are visible in the browser bundle; production should mint short-lived credentials through an authenticated endpoint instead of committing long-term TURN secrets. |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | API secrets | Replace seeded demo credentials before first real login |
| Release keystore + passwords | Protected CI/secret store | APK signing; never in Git or the APK |
| TURN credentials | Server secret store | Required for reliable WebRTC across NAT; STUN alone is insufficient |

Never commit `.env`, private keys, release keystores, database dumps, real member data or officer personal contact lists. `.gitignore` covers common local files, but secret scanning and repository access controls are still required.

### GitHub → Render

1. Create a private GitHub repository and push the project.
2. Enable branch protection, required reviews and secret scanning.
3. In Render, choose **New → Blueprint** and select the repository.
4. Render reads `render.yaml`.
5. Add `DATABASE_URL`, `ADMIN_PASSWORD`, `CLIENT_ORIGIN`, `VITE_API_URL` and `FCM_SERVICE_ACCOUNT_JSON` (or `FCM_SERVICE_ACCOUNT_BASE64`) when prompted. Let Render generate `JWT_SECRET` or provide a strong managed secret.
6. Deploy the API and static frontend.
7. Run `npm --prefix server run prisma:migrate` against the production database from a trusted environment.
8. Seed only demo/staging data. Do not seed production with fake officer contacts.
9. Add a custom domain and HTTPS.
10. Add the SPA rewrite `/* → /index.html` for React Router.
11. Publish `build/THRINETRA-0.2.20-debug.apk` as the `v0.2.20` GitHub Release asset and confirm the website button uses the direct GitHub Release URL. Do not copy the APK into `public/downloads`, so Render does not serve it.
12. Verify `GET /api/health`, protected-route `401` responses and CORS from the real frontend origin.

## 12. Production release gates

Before calling THRINETRA a real safety service:

- Complete every physical-device drill and publish a supported-device matrix.
- Obtain formal CISF/organizational authorization and a named service owner.
- Replace the debug key, application ID and test versioning with a controlled release process.
- Review Google Play policy for SMS, background location, foreground microphone, full-screen intents and battery optimisation. Direct/enterprise distribution may be required.
- Use dedicated revocable device tokens instead of a pasted prototype login JWT.
- Add administrator MFA, session/device revocation, rate limiting and abuse monitoring.
- Add monitored uptime, paging, backups, restore drills and incident response.
- Verify all public contacts and obtain the authorized senior-officer/Internal Committee directory.
- Add official complaint receipt tracking; never claim submission without a confirmed receipt.
- Complete privacy, legal, accessibility, security and safety reviews.
- Keep allegations explicitly unverified; six votes trigger review, never a finding of guilt.
