# THRINETRA native Android test app

The native app is in [`../android-native`](../android-native). It is a framework-only Java/XML safety-core test build, not a WebView wrapper and not a production emergency service.

## Build

Requirements: JDK 17+, Android SDK Platform 35, Build Tools 35.0.0, `zip`, `keytool`.

```bash
export ANDROID_HOME="$HOME/.cache/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
./android-native/build-apk.sh
```

Output: `public/downloads/THRINETRA-0.1.0-debug.apk`.

The direct build uses `aapt2`, `javac`, `d8`, `zipalign` and `apksigner`. It does not use Gradle, Kotlin, Compose, AndroidX, WorkManager, Retrofit or Room. Build intermediates stay in `$HOME/.cache/thrinetra-native-build` by default.

Override the compiled API URL with:

```bash
THRINETRA_API_URL="https://your-api.example.com/api" ./android-native/build-apk.sh
```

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

## Not yet production-complete

- No physical-device test was possible in the build workspace.
- Speech recognition is best-effort, not guaranteed 24/7, and has a battery/network cost.
- Full-screen intents and background starts are restricted on modern Android/OEMs.
- The APK is debug-signed; release signing and a production application ID are still required.
- Nearby matching, WebRTC calls, station SQLite data, Red Flag Board and admin screens are not implemented natively yet.
- Named senior women officer and Internal Committee contacts require an authorized CISF directory. No personal numbers or private emails were invented.

See [`../THRINETRA_BUILD_GUIDE.md`](../THRINETRA_BUILD_GUIDE.md) for the exact permission matrix, installation steps, device drills, production database/secrets and GitHub/Render deployment instructions.
