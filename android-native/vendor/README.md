# Bundled offline voice dependencies

These files are vendored so the APK builds without Gradle, Maven or network access at build time.

| File | Source | License |
|---|---|---|
| `vosk-android-0.3.75.aar` | https://repo1.maven.org/maven2/com/alphacephei/vosk-android/0.3.75/vosk-android-0.3.75.aar | Apache-2.0 |
| `jna-5.18.1.aar` | https://repo1.maven.org/maven2/net/java/dev/jna/jna/5.18.1/jna-5.18.1.aar | Apache-2.0 / LGPL-2.1 dual license; this build uses the Apache-2.0 option |
| `vosk-model-small-en-us-0.15.zip` | https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip | Apache-2.0 |

Verify the pinned artifacts with:

```bash
cd android-native/vendor
sha256sum -c SHA256SUMS
```

The build script extracts the AAR bytecode and native libraries, then packages only `arm64-v8a` and `armeabi-v7a`. The English model is extracted into the APK assets and copied once into private app storage on first use. Recognition is on-device and offline.

Vosk project: https://alphacephei.com/vosk/

JNA project: https://github.com/java-native-access/jna

Firebase Messaging 25.0.1 and its resolved AndroidX/Play-services runtime are kept outside the saved workspace at `/var/tmp/thrinetra-heavy/firebase`. Regenerate them with `python3 android-native/scripts/fetch-firebase-deps.py`. The build reads `firebase-deps.json` from that directory and packages the pinned bytecode without network dependency resolution.
