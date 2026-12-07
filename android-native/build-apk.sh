#!/usr/bin/env bash
# Direct native Android build: aapt2 -> kotlinc/javac -> d8 -> zipalign -> apksigner.
# No Gradle or AndroidX is required. Kotlin compiles the full-client launcher;
# the existing framework-only safety core remains Java for maximum compatibility.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$ROOT/.." && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/.cache/android-sdk}}"
BUILD="${THRINETRA_NATIVE_BUILD:-$HOME/.cache/thrinetra-native-build}"
KOTLIN_HOME="${KOTLIN_HOME:-$HOME/.cache/kotlin-compiler}"
BT="$SDK/build-tools/35.0.0"
ANDROID_JAR="$SDK/platforms/android-35/android.jar"
APK_OUT="$PROJECT_ROOT/public/downloads/THRINETRA-0.2.0-debug.apk"
API_URL="${THRINETRA_API_URL:-https://thrinetra.onrender.com/api}"
KOTLINC="$KOTLIN_HOME/bin/kotlinc"
KOTLIN_STDLIB="$KOTLIN_HOME/lib/kotlin-stdlib.jar"
[[ "$API_URL" == https://* && "$API_URL" != *\"* && "$API_URL" != *\\* ]] || { echo "THRINETRA_API_URL must be an HTTPS URL without quotes/backslashes." >&2; exit 1; }

for tool in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$KOTLINC" "$KOTLIN_STDLIB"; do
  [[ -x "$tool" || -f "$tool" ]] || { echo "Missing Android/Kotlin build tool: $tool" >&2; exit 1; }
done
[[ -f "$ANDROID_JAR" ]] || { echo "Missing Android 35 platform: $ANDROID_JAR" >&2; exit 1; }
command -v javac >/dev/null || { echo "Install JDK 17+ (javac) first." >&2; exit 1; }
command -v zip >/dev/null || { echo "Install zip first." >&2; exit 1; }
command -v keytool >/dev/null || { echo "Install keytool first." >&2; exit 1; }

rm -rf "$BUILD"
mkdir -p "$BUILD/generated" "$BUILD/classes" "$BUILD/kotlin-classes" "$BUILD/dex"
echo "[1/8] Compiling resources"
"$BT/aapt2" compile --dir "$ROOT/res" -o "$BUILD/resources.zip"

echo "[2/8] Linking resources and generating R.java"
mkdir -p "$BUILD/generated/com/thrinetra/safety"
cat > "$BUILD/generated/com/thrinetra/safety/BuildConfig.java" <<EOF
package com.thrinetra.safety;
public final class BuildConfig {
    public static final String API_BASE_URL = "$API_URL";
    public static final boolean DEBUG = true;
}
EOF
"$BT/aapt2" link \
  -o "$BUILD/base.apk" \
  --manifest "$ROOT/AndroidManifest.xml" \
  -I "$ANDROID_JAR" \
  -R "$BUILD/resources.zip" \
  --java "$BUILD/generated" \
  --min-sdk-version 26 \
  --target-sdk-version 35 \
  --auto-add-overlay \
  --version-code 2 \
  --version-name 0.2.0

echo "[3/8] Compiling framework-only Java safety core"
find "$ROOT/src" "$BUILD/generated" -name '*.java' -print > "$BUILD/sources.txt"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$ANDROID_JAR" \
  -d "$BUILD/classes" @"$BUILD/sources.txt"
(cd "$BUILD/classes" && zip -q -r "$BUILD/classes.jar" .)

echo "[4/8] Compiling Kotlin full-client launcher"
find "$ROOT/src" -name '*.kt' -print > "$BUILD/kotlin-sources.txt"
"$KOTLINC" -jvm-target 1.8 -no-reflect -classpath "$ANDROID_JAR:$BUILD/classes" \
  -d "$BUILD/kotlin-classes" @"$BUILD/kotlin-sources.txt"
(cd "$BUILD/kotlin-classes" && zip -q -r "$BUILD/kotlin-classes.jar" .)

echo "[5/8] Converting Kotlin, Java and stdlib bytecode to DEX"
"$BT/d8" --lib "$ANDROID_JAR" --min-api 26 --output "$BUILD/dex" \
  "$BUILD/kotlin-classes.jar" "$BUILD/classes.jar" "$KOTLIN_STDLIB"
(cd "$BUILD/dex" && zip -q "$BUILD/base.apk" classes.dex)

echo "[6/8] Aligning and signing the debug APK"
KEYSTORE="${THRINETRA_KEYSTORE:-$HOME/.cache/thrinetra-debug.keystore}"
mkdir -p "$(dirname "$KEYSTORE")"
if [[ ! -f "$KEYSTORE" ]]; then
  keytool -genkeypair -noprompt -keystore "$KEYSTORE" \
    -storepass android -keypass android -alias androiddebugkey \
    -dname "CN=Android Debug,O=Android,C=US" -keyalg RSA -keysize 2048 -validity 10000 >/dev/null 2>&1
fi
chmod 600 "$KEYSTORE"
"$BT/zipalign" -f -p 4 "$BUILD/base.apk" "$BUILD/aligned.apk"
mkdir -p "$(dirname "$APK_OUT")"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias androiddebugkey \
  --ks-pass pass:android --key-pass pass:android \
  --out "$APK_OUT" "$BUILD/aligned.apk"
rm -f "$APK_OUT.idsig"
"$BT/apksigner" verify --verbose "$APK_OUT"

echo "[7/8] APK metadata"
"$BT/aapt2" dump badging "$APK_OUT" | grep -E "^(package|sdkVersion|targetSdkVersion|application-label|launchable-activity):"
echo "[8/8] APK ready"
ls -lh "$APK_OUT"
echo "Build intermediates: $BUILD (outside the saved workspace by default)"
