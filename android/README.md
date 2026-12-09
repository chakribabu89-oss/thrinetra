# THRINETRA Kotlin Android app

The Android app is in [`../android-native`](../android-native). Version 0.2.19 is a Kotlin launcher around the complete responsive THRINETRA client plus the framework-only native safety core and a continuous offline Vosk listener.

## What appears on the phone

- The launcher opens `https://thrinetra.onrender.com/login?source=app` in a secured WebView, so the public website landing/instructions are skipped.
- Login and create-account appear first; after authentication, home, reports, Red Flag Board, contacts, officers, profile, support and admin routes are the same screens as the deployed website.
- A floating native **SOS** button opens the protection screen from authenticated web screens; it stays hidden on login, registration and public pages.
- The SOS screen’s single Protection toggle explains and requests every runtime permission needed for SOS, notifications and nearby calls, then guides through background location, full-screen alerts and battery settings.
- The native protection screen retains voice-listener onboarding, SMS/GPS SOS, retries, permissions, public helplines and the home-screen widget.
- Android back navigation follows WebView history before leaving the app.

This is a hybrid Kotlin Android client, not a claim that every web screen has been reimplemented as Compose or native XML. It is not a production emergency service.

## Build

Requirements: JDK 17+, Kotlin compiler 2.x, Android SDK Platform 35, Build Tools 35.0.0, `zip`, `unzip`, `sha256sum`, `keytool`.

```bash
export ANDROID_HOME="$HOME/.cache/android-sdk"
export ANDROID_SDK_ROOT="$ANDROID_HOME"
export KOTLIN_HOME="$HOME/.cache/kotlin-compiler"
./android-native/build-apk.sh
```

Output: `public/downloads/THRINETRA-0.2.19-debug.apk` (about 65 MB, ARM64/ARMv7).

The direct build uses `aapt2`, `kotlinc`, `javac`, `d8`, `zipalign` and `apksigner`. It does not use Gradle or Compose. Firebase Messaging and its required AndroidX runtime jars are vendored outside the saved workspace. Build intermediates stay in `$HOME/.cache/thrinetra-native-build` by default. The debug keystore is kept separately at `$HOME/.cache/thrinetra-debug.keystore` so later test builds can update the installed app.

For FCM, the build reads `/var/tmp/thrinetra-heavy/firebase/google-services.json` and `/var/tmp/thrinetra-heavy/firebase/firebase-deps.json` by default. Override the directory with `THRINETRA_FIREBASE_DIR`. The server must separately receive `FCM_SERVICE_ACCOUNT_JSON` or `FCM_SERVICE_ACCOUNT_BASE64`; never put that private key in the APK.

Override the compiled native API URL with:

```bash
THRINETRA_API_URL="https://your-api.example.com/api" ./android-native/build-apk.sh
```

The WebView website URL is `websiteUrl` in `MainActivity.kt`; change it together with the API URL for a different deployment.

## Implemented safety core

- Explicit consent and runtime-permission onboarding
- Continuous foreground Vosk listener with a constrained grammar, configurable phrase and error recovery; no system recognizer restart loop
- Native JavaScript bridge that syncs the web Voice Commands screen, member session and trusted contacts with Android
- Persistent member login with rotating refresh tokens; closing the app no longer clears the session
- Automatic voice-triggered SOS dispatch
- Fresh GPS/network location with a 20-second wait and last-known fallback
- Direct SMS to up to four trusted contacts
- Idempotent backend SOS receipts with a durable retry queue
- 30-second duplicate-trigger guard
- Locked-screen warning activity, vibration and 112 dialer action
- THRINETRA home-screen widget with status, controls and SOS
- Best-effort boot restart and battery-optimisation guidance
- Public helplines: 112, CISF DMRC 155655, DMRC 155370, Women Helpline 1091, Delhi Police Metro 1511
- Optional API-token entry/removal in app-private storage
- Firebase Cloud Messaging registration with background network I/O and high-priority nearby-call data messages
- Foreground incoming-call service that keeps CallStyle notifications, ringtone, vibration and a CPU wake lock alive after the app task is removed
- Authenticated SDP-offer fetch after opening the native call screen, keeping FCM payloads below the 4 KB limit
- Dedicated THRINETRA update channel and foreground display for administrator broadcast notifications
- Server-side answered, missed, rejected, cancelled and failed call history
- Connecting, ringing and disconnected call tones with a live minutes-and-seconds call timer

## Updating from 0.1.0

Version 0.2.19 uses the same replacement debug signing key as 0.2.8 because the original keystore was lost during workspace cleanup. Uninstall 0.2.4 or earlier once before installing 0.2.19; Android will otherwise reject the update with “App not installed.” This clears local Android settings and contacts, but not the web account. Later 0.2.19 builds use the replacement key and can update normally.

## Not yet production-complete

- No physical-device or emulator test was possible in the build workspace.
- WebView screens require network access; native SMS remains the offline SOS path.
- Speech recognition is offline and best-effort, not guaranteed 24/7, and has a battery cost. Android 15+ may require reopening the app once after reboot.
- Full-screen intents and background starts are restricted on modern Android/OEMs.
- The APK is debug-signed; release signing and a production application ID are still required.
- Nearby audio calling uses real WebRTC signalling and requires microphone permission plus a live connection. Android 0.2.19 pauses the native Vosk listener while a call uses the microphone and resumes it afterward; physical-device and restrictive-NAT testing are still required.
- Named senior women officer and Internal Committee contacts require an authorized CISF directory. No personal numbers or private emails were invented.

See [`../THRINETRA_BUILD_GUIDE.md`](../THRINETRA_BUILD_GUIDE.md) for permissions, installation steps, device drills, production secrets and deployment instructions.
