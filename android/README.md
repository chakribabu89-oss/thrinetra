# THRINETRA Kotlin Android app

The Android app is in [`../android-native`](../android-native). Version 0.2.1 is a Kotlin launcher around the complete responsive THRINETRA client plus the existing framework-only native safety core.

## What appears on the phone

- The launcher opens `https://thrinetra.onrender.com/login?source=app` in a secured WebView, so the public website landing/instructions are skipped.
- Login and create-account appear first; after authentication, home, reports, Red Flag Board, contacts, officers, profile, support and admin routes are the same screens as the deployed website.
- A floating native **SOS** button opens the protection screen from any web screen.
- The native protection screen retains voice-listener onboarding, SMS/GPS SOS, retries, permissions, public helplines and the home-screen widget.
- Android back navigation follows WebView history before leaving the app.

This is a hybrid Kotlin Android client, not a claim that every web screen has been reimplemented as Compose or native XML. It is not a production emergency service.

## Build

Requirements: JDK 17+, Kotlin compiler 2.x, Android SDK Platform 35, Build Tools 35.0.0, `zip`, `keytool`.

```bash
export ANDROID_HOME="$HOME/.cache/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export KOTLIN_HOME="$HOME/.cache/kotlin-compiler"
./android-native/build-apk.sh
```

Output: `public/downloads/THRINETRA-0.2.1-debug.apk`.

The direct build uses `aapt2`, `kotlinc`, `javac`, `d8`, `zipalign` and `apksigner`. It does not use Gradle, Compose or AndroidX. Build intermediates stay in `$HOME/.cache/thrinetra-native-build` by default. The debug keystore is kept separately at `$HOME/.cache/thrinetra-debug.keystore` so later test builds can update the installed app.

Override the compiled native API URL with:

```bash
THRINETRA_API_URL="https://your-api.example.com/api" ./android-native/build-apk.sh
```

The WebView website URL is `websiteUrl` in `MainActivity.kt`; change it together with the API URL for a different deployment.

## Implemented safety core

- Explicit consent and runtime-permission onboarding
- Foreground `SpeechRecognizer` listener with restart/backoff and configurable phrase
- Automatic voice-triggered SOS dispatch
- GPS/network location with a 20-second wait and last-known fallback
- Direct SMS to up to four trusted contacts
- Idempotent backend SOS receipts with a durable retry queue
- 30-second duplicate-trigger guard
- Locked-screen warning activity, vibration and 112 dialer action
- THRINETRA home-screen widget with status, controls and SOS
- Best-effort boot restart and battery-optimisation guidance
- Public helplines: 112, CISF DMRC 155655, DMRC 155370, Women Helpline 1091, Delhi Police Metro 1511
- Optional API-token entry/removal in app-private storage

## Updating from 0.1.0

The old 0.1.0 APK was signed with a different debug key. Uninstall the old THRINETRA app once before installing 0.2.1; Android will otherwise reject the update with “App not installed.” Version 0.2.1 and later builds from this workspace use the persistent key above.

## Not yet production-complete

- No physical-device or emulator test was possible in the build workspace.
- WebView screens require network access; native SMS remains the offline SOS path.
- Speech recognition is best-effort, not guaranteed 24/7, and has a battery/network cost.
- Full-screen intents and background starts are restricted on modern Android/OEMs.
- The APK is debug-signed; release signing and a production application ID are still required.
- Nearby calling, live-location sharing and some safety flows remain simulations.
- Named senior women officer and Internal Committee contacts require an authorized CISF directory. No personal numbers or private emails were invented.

See [`../THRINETRA_BUILD_GUIDE.md`](../THRINETRA_BUILD_GUIDE.md) for permissions, installation steps, device drills, production secrets and deployment instructions.
