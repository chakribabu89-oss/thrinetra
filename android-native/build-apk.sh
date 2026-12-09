#!/usr/bin/env bash
# Direct native Android build: aapt2 -> kotlinc/javac -> d8 -> zipalign -> apksigner.
# No Gradle or AndroidX is required. Vosk/JNA bytecode and ARM native libraries
# are vendored, and the offline English model is packaged as compressed assets.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$ROOT/.." && pwd)"
VENDOR="$ROOT/vendor"
FIREBASE_DIR="${THRINETRA_FIREBASE_DIR:-/var/tmp/thrinetra-heavy/firebase}"
GOOGLE_SERVICES="$FIREBASE_DIR/google-services.json"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/.cache/android-sdk}}"
BUILD="${THRINETRA_NATIVE_BUILD:-$HOME/.cache/thrinetra-native-build}"
KOTLIN_HOME="${KOTLIN_HOME:-$HOME/.cache/kotlin-compiler}"
BT="$SDK/build-tools/35.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
APK_OUT="$PROJECT_ROOT/public/downloads/THRINETRA-0.2.18-debug.apk"
API_URL="${THRINETRA_API_URL:-https://thrinetra.onrender.com/api}"
KOTLINC="$KOTLIN_HOME/bin/kotlinc"
KOTLIN_STDLIB="$KOTLIN_HOME/lib/kotlin-stdlib.jar"
VOSK_AAR="$VENDOR/vosk-android-0.3.75.aar"
JNA_AAR="$VENDOR/jna-5.18.1.aar"
MODEL_ZIP="$VENDOR/vosk-model-small-en-us-0.15.zip"
[[ "$API_URL" == https://* && "$API_URL" != *\"* && "$API_URL" != *\\* ]] || { echo "THRINETRA_API_URL must be an HTTPS URL without quotes/backslashes." >&2; exit 1; }

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$KOTLINC" "$KOTLIN_STDLIB"; do
  [[ -x "$tool" || -f "$tool" ]] || { echo "Missing Android/Kotlin build tool: $tool" >&2; exit 1; }
done
[[ -f "$ANDROID_JAR" ]] || { echo "Missing Android 35 platform: $ANDROID_JAR" >&2; exit 1; }
[[ -f "$GOOGLE_SERVICES" ]] || { echo "Missing Firebase Android config: $GOOGLE_SERVICES" >&2; exit 1; }
[[ -f "$FIREBASE_DIR/firebase-deps.json" ]] || { echo "Missing Firebase dependency manifest: $FIREBASE_DIR/firebase-deps.json" >&2; exit 1; }
for tool in javac zip unzip sha256sum keytool python3; do
  command -v "$tool" >/dev/null || { echo "Missing build tool: $tool" >&2; exit 1; }
done
for artifact in "$VOSK_AAR" "$JNA_AAR" "$MODEL_ZIP"; do
  [[ -f "$artifact" ]] || { echo "Missing vendored dependency: $artifact" >&2; exit 1; }
done
(cd "$VENDOR" && sha256sum -c SHA256SUMS)

rm -rf "$BUILD"
mkdir -p "$BUILD/generated" "$BUILD/classes" "$BUILD/kotlin-classes" "$BUILD/dex" \
  "$BUILD/deps/vosk" "$BUILD/deps/jna" "$BUILD/deps/firebase" "$BUILD/model" "$BUILD/assets" "$BUILD/native-libs"

echo "[1/10] Extracting vendored Vosk, JNA and the offline model"
unzip -q "$VOSK_AAR" classes.jar 'jni/*' -d "$BUILD/deps/vosk"
unzip -q "$JNA_AAR" classes.jar 'jni/*' -d "$BUILD/deps/jna"
unzip -q "$MODEL_ZIP" -d "$BUILD/model"
cp -R "$BUILD/model/vosk-model-small-en-us-0.15" "$BUILD/assets/model-en-us"
for abi in arm64-v8a armeabi-v7a; do
  mkdir -p "$BUILD/native-libs/lib/$abi"
  cp "$BUILD/deps/vosk/jni/$abi/libvosk.so" "$BUILD/native-libs/lib/$abi/libvosk.so"
  cp "$BUILD/deps/jna/jni/$abi/libjnidispatch.so" "$BUILD/native-libs/lib/$abi/libjnidispatch.so"
done

echo "[2/10] Preparing Firebase Cloud Messaging and Android configuration"
python3 - "$FIREBASE_DIR/firebase-deps.json" "$BUILD/deps/firebase" "$BUILD/firebase-jars.txt" <<'PY'
import json, shutil, sys
from pathlib import Path
manifest_path, output_dir, list_path = map(Path, sys.argv[1:4])
output_dir.mkdir(parents=True, exist_ok=True)
manifest = json.loads(manifest_path.read_text())
jars = []
for entry in manifest:
    for jar in entry.get('jars', []):
        source = Path(jar)
        if not source.is_file():
            raise SystemExit(f'Missing Firebase dependency: {source}')
        target = output_dir / source.name
        shutil.copy2(source, target)
        jars.append(str(target))
list_path.write_text('\n'.join(jars) + '\n')
print(f'Prepared {len(jars)} Firebase/AndroidX jars')
PY
FIREBASE_CP="$(paste -sd: "$BUILD/firebase-jars.txt")"

echo "[3/10] Compiling resources"
"$BT/aapt2" compile --dir "$ROOT/res" -o "$BUILD/resources.zip"

echo "[3/10] Linking resources, assets and generating R.java"
mkdir -p "$BUILD/generated/com/thrinetra/safety"
cat > "$BUILD/generated/com/thrinetra/safety/BuildConfig.java" <<EOF
package com.thrinetra.safety;
public final class BuildConfig {
    public static final String API_BASE_URL = "$API_URL";
    public static final boolean DEBUG = true;
}
EOF
python3 - "$GOOGLE_SERVICES" "$BUILD/generated/com/thrinetra/safety/FirebaseConfig.java" <<'PY'
import json, sys
from pathlib import Path
config = json.loads(Path(sys.argv[1]).read_text())
client = next(item for item in config['client'] if item['client_info']['android_client_info']['package_name'] == 'com.thrinetra.safety')
info = config['project_info']
values = {
    'APPLICATION_ID': client['client_info']['mobilesdk_app_id'],
    'PROJECT_ID': info['project_id'],
    'API_KEY': client['api_key'][0]['current_key'],
    'GCM_SENDER_ID': info['project_number'],
    'STORAGE_BUCKET': info.get('storage_bucket', ''),
}
lines = ['package com.thrinetra.safety;', 'public final class FirebaseConfig {']
for key, value in values.items():
    lines.append(f'    public static final String {key} = {json.dumps(value)};')
lines.append('}')
Path(sys.argv[2]).write_text('\n'.join(lines) + '\n')
PY
"$BT/aapt2" link \
  -o "$BUILD/base.apk" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -I "$ANDROID_JAR" \
  -R "$BUILD/resources.zip" \
  -A "$BUILD/assets" \
  --java "$BUILD/generated" \
  --min-sdk-version 26 \
  --target-sdk-version 35 \
  --auto-add-overlay \
  --version-code 20 \
  --version-name 0.2.18

echo "[4/10] Compiling Java safety core and bundled Vosk/JNA APIs"
find "$ROOT/src" "$BUILD/generated" -name '*.java' -print > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 \
  -classpath "$ANDROID_JAR:$BUILD/deps/vosk/classes.jar:$BUILD/deps/jna/classes.jar:$FIREBASE_CP" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"
(cd "$BUILD/classes" && zip -q -r "$BUILD/classes.jar" .)

echo "[5/10] Compiling Kotlin full-client launcher"
find "$ROOT/src" -name '*.kt' -print > "$BUILD/kotlin-sources.txt"
"$KOTLINC" -jvm-target 1.8 -no-reflect \
  -classpath "$ANDROID_JAR:$BUILD/classes:$BUILD/deps/vosk/classes.jar:$BUILD/deps/jna/classes.jar:$FIREBASE_CP" \
  -d "$BUILD/kotlin-classes" @"$BUILD/kotlin-sources.txt"
(cd "$BUILD/kotlin-classes" && zip -q -r "$BUILD/kotlin-classes.jar" .)

echo "[6/10] Converting Kotlin, Java, Vosk, JNA and stdlib bytecode to DEX"
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  "$BUILD/kotlin-classes.jar" "$BUILD/classes.jar" \
  "$BUILD/deps/vosk/classes.jar" "$BUILD/deps/jna/classes.jar" "$KOTLIN_STDLIB" \
  $(cat "$BUILD/firebase-jars.txt")
(cd "$BUILD/dex" && zip -q "$BUILD/base.apk" classes.dex)

echo "[7/10] Adding ARM native libraries"
(cd "$BUILD/native-libs" && zip -0 -q -r "$BUILD/base.apk" lib)

echo "[8/10] Aligning for 16 KB memory pages and signing the debug APK"
KEYSTORE="${THRINETRA_KEYSTORE:-$HOME/.cache/thrinetra-debug.keystore}"
mkdir -p "$(dirname "$KEYSTORE")"
if [[ ! -f "$KEYSTORE" ]]; then
  keytool -genkeypair -noprompt -keystore "$KEYSTORE" \
    -storepass android -keypass android -alias androiddebugkey \
    -dname "CN=Android Debug,O=Android,C=US" -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1
fi
chmod 600 "$KEYSTORE"
"$BT/zipalign" -f -P 16 4 "$BUILD/base.apk" "$BUILD/aligned.apk"
mkdir -p "$(dirname "$APK_OUT")"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --v4-signing-enabled false \
  --out "$APK_OUT" "$BUILD/aligned.apk"
rm -f "$APK_OUT.idsig"
"$BT/apksigner" verify --verbose "$APK_OUT"
"$BT/zipalign" -c -P 16 4 "$APK_OUT"

echo "[9/10] APK metadata"
"$BT/aapt2" dump badging "$APK_OUT" | grep -E "^(package|sdkVersion|targetSdkVersion|application-label|launchable-activity|native-code):"
unzip -l "$APK_OUT" | grep -E 'assets/model-en-us/(am/final.mdl|graph/HCLr.fst)|lib/(arm64-v8a|armeabi-v7a)/(libvosk|libjnidispatch).so'

echo "[10/10] APK ready"
ls -lh "$APK_OUT"
sha256sum "$APK_OUT"
echo "Build intermediates: $BUILD (outside the saved workspace by default)"
