#!/bin/bash
# FreeTV v0.4 manual Media3 build.
#
# Why not Gradle? A real Gradle 8.7 build was attempted first (see report.md v0.4):
# this VM intercepts outbound TCP from Java processes ("muse: Other TCP connections
# is turned off for this assistant"), so the Gradle client can never talk to its
# daemon over loopback TCP ("Could not receive a message from the daemon /
# Unexpected type tag 109"). Dependency *fetching* works fine through the HTTP
# proxy with curl, so this script builds with the REAL Media3 1.4.1 AARs using
# the same aapt2/javac/d8/apksigner toolchain as v0.1-v0.3. No substitute player.
#
# Usage: ./manual-build.sh <versionCode> <versionName>   (defaults 4 0.4)
set -e
VC=${1:-4}; VN=${2:-0.4}
export JAVA_HOME=~/workspace/tools/jdk-21
export PATH=$JAVA_HOME/bin:$PATH
BT=~/workspace/tools/android-sdk/build-tools/35.0.0
JAR=~/workspace/tools/android-sdk/platforms/android-35/android.jar
ROOT=~/workspace/freetv-app
APP=$ROOT/android
RAW=$ROOT/gradle-libs/raw
WORK=$ROOT/gradle/work
SIGN=$ROOT/hidden_files/signing
PW=$(cat "$SIGN/keystore-password.txt")

sed -i "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VC\"/; s/android:versionName=\"[^\"]*\"/android:versionName=\"$VN\"/" "$APP/AndroidManifest.xml"

rm -rf "$WORK"
mkdir -p "$WORK/extracted" "$WORK/jars" "$WORK/res" "$WORK/gen" "$WORK/classes" "$WORK/dex"

# 1. Extract AARs: classes.jar -> jars/, res/ noted, jni/ -> native libs, package names + R.txt packages
EXTRA_PKGS=""
for aar in "$RAW"/*.aar; do
  name=$(basename "$aar" .aar)
  dest="$WORK/extracted/$name"
  mkdir -p "$dest"
  unzip -q -o "$aar" -d "$dest"
  [ -f "$dest/classes.jar" ] && cp "$dest/classes.jar" "$WORK/jars/$name.jar"
  if [ -f "$dest/R.txt" ]; then
    pkg=$(grep -o 'package="[^"]*"' "$dest/AndroidManifest.xml" | head -1 | sed 's/package="//;s/"//')
    [ -n "$pkg" ] && EXTRA_PKGS="$EXTRA_PKGS:$pkg"
  fi
done
EXTRA_PKGS=${EXTRA_PKGS#:}
echo "Extra R packages: $EXTRA_PKGS"

# plain jars (annotation, collection, guava, ...)
for j in "$RAW"/*.jar; do cp "$j" "$WORK/jars/"; done

# Strip placeholder R classes from library jars (aapt2 link regenerates them with final IDs)
for j in "$WORK/jars"/*.jar; do
  if unzip -l "$j" | grep -qE '/R(\$|\.class)'; then
    zip -q -d "$j" '*/R.class' '*/R$*.class' || true
  fi
done

# 2. Compile resources: app res first (highest priority), then each library res
RESZIPS=""
$BT/aapt2 compile --dir "$APP/res-src" -o "$WORK/res/app.zip"
RESZIPS="$WORK/res/app.zip"
for d in "$WORK/extracted"/*/; do
  name=$(basename "$d")
  if [ -d "$d/res" ] && [ -n "$(ls -A "$d/res" 2>/dev/null)" ]; then
    $BT/aapt2 compile --dir "$d/res" -o "$WORK/res/$name.zip"
    RESZIPS="$RESZIPS $WORK/res/$name.zip"
  fi
done

# 3. Link everything into the unsigned APK (assets = freetv.html catalogue UI)
$BT/aapt2 link -o "$WORK/app-unsigned.apk" -I "$JAR" \
  --manifest "$APP/AndroidManifest.xml" -A "$APP/assets" \
  --auto-add-overlay --java "$WORK/gen" \
  --extra-packages "$EXTRA_PKGS" \
  $RESZIPS

# 4. Compile app Java + generated R classes against android.jar and all library jars
CP=$(ls "$WORK/jars"/*.jar | tr '\n' ':')
find "$APP/src" "$WORK/gen" -name '*.java' > "$WORK/sources.txt"
javac -source 8 -target 8 -bootclasspath "$JAR" -cp "$CP" -d "$WORK/classes" @"$WORK/sources.txt"

# 5. Dex app classes + all library jars (d8 multidexes automatically at min-api 26).
# Note: d8 rejects a bare classes *directory* ("Unsupported source file type"), so jar it first.
(cd "$WORK/classes" && zip -q -r "$WORK/app-classes.jar" .)
$BT/d8 --release --min-api 26 --lib "$JAR" --output "$WORK/dex" \
  "$WORK/app-classes.jar" "$WORK/jars"/*.jar

# 6. Package dex files (+ native .so if any AAR shipped them), align, sign
(cd "$WORK/dex" && zip -q "$WORK/app-unsigned.apk" classes*.dex)
for d in "$WORK/extracted"/*/; do
  if [ -d "$d/jni" ]; then
    (cd "$d" && find jni -name '*.so' | while read -r so; do
       abi=$(basename "$(dirname "$so")")
       mkdir -p "$WORK/lib/$abi"
       cp "$so" "$WORK/lib/$abi/"
     done)
  fi
done
[ -d "$WORK/lib" ] && (cd "$WORK" && zip -q app-unsigned.apk -r lib)
$BT/zipalign -f 4 "$WORK/app-unsigned.apk" "$WORK/app-aligned.apk"
$BT/apksigner sign --ks "$SIGN/freetv-release.jks" --ks-key-alias freetv \
  --ks-pass "pass:$PW" --key-pass "pass:$PW" \
  --out "$WORK/FreeTV-v$VN.apk" "$WORK/app-aligned.apk"
$BT/apksigner verify --print-certs "$WORK/FreeTV-v$VN.apk"
mkdir -p "$ROOT/files"
cp "$WORK/FreeTV-v$VN.apk" "$ROOT/files/"
echo "Built and copied: files/FreeTV-v$VN.apk (versionCode $VC)"
