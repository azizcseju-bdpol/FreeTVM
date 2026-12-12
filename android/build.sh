#!/bin/bash
# FreeTV build — usage: ./build.sh <versionCode> <versionName>
# Signs with FreeTV's OWN release keystore in ../hidden_files/signing (never the budget app's).
set -e
VC=${1:?versionCode required}; VN=${2:?versionName required}
export JAVA_HOME=~/workspace/tools/jdk-21
export PATH=$JAVA_HOME/bin:$PATH
BT=~/workspace/tools/android-sdk/build-tools/35.0.0
JAR=~/workspace/tools/android-sdk/platforms/android-35/android.jar
PROJ="$(cd "$(dirname "$0")" && pwd)"
SIGN="$PROJ/../hidden_files/signing"
PW=$(cat "$SIGN/keystore-password.txt")
cd "$PROJ"
sed -i "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VC\"/; s/android:versionName=\"[^\"]*\"/android:versionName=\"$VN\"/" AndroidManifest.xml
rm -rf build && mkdir -p build/classes build/dex
javac -source 8 -target 8 -bootclasspath "$JAR" -d build/classes src/com/aziz/freetv/MainActivity.java
$BT/d8 --release --lib "$JAR" --output build/dex build/classes/com/aziz/freetv/*.class
$BT/aapt2 compile --dir res-src -o build/res.zip
$BT/aapt2 link -o build/app-unsigned.apk -I "$JAR" --manifest AndroidManifest.xml -A assets build/res.zip
(cd build && zip -q app-unsigned.apk -j dex/classes.dex)
$BT/zipalign -f 4 build/app-unsigned.apk build/app-aligned.apk
$BT/apksigner sign --ks "$SIGN/freetv-release.jks" --ks-key-alias freetv --ks-pass "pass:$PW" --key-pass "pass:$PW" --out "build/FreeTV-v$VN.apk" build/app-aligned.apk
$BT/apksigner verify --print-certs "build/FreeTV-v$VN.apk"
mkdir -p ~/workspace/freetv-app/files
cp "build/FreeTV-v$VN.apk" ~/workspace/freetv-app/files/
echo "Built and copied: files/FreeTV-v$VN.apk (versionCode $VC)"
