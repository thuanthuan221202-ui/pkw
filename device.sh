#!/bin/bash
set -euo pipefail
python3 mobile.py
node verify.cjs
node mobile-test.cjs
plutil -lint Mobile.xcodeproj/project.pbxproj
xcodebuild -project Mobile.xcodeproj -target Practice -configuration Release -sdk iphoneos \
 ARCHS=arm64 CODE_SIGNING_ALLOWED=NO SYMROOT="$PWD/build/products" OBJROOT="$PWD/build/obj" build
app="build/products/Release-iphoneos/Practice.app"
test -x "$app/Practice"
cmp build/LongHuyet.html "$app/LongHuyet.html"
test "$(plutil -extract MinimumOSVersion raw "$app/Info.plist")" = "16.1"
test "$(plutil -extract UIFileSharingEnabled raw "$app/Info.plist")" = true
test "$(plutil -extract LSSupportsOpeningDocumentsInPlace raw "$app/Info.plist")" = true
xcrun lipo -verify_arch arm64 "$app/Practice"
xcrun vtool -show-build "$app/Practice" | tee build/target.txt
grep -Eq 'platform[[:space:]]+IOS$' build/target.txt
mkdir -p build/Payload
ditto "$app" build/Payload/Practice.app
cd build
ditto -c -k --keepParent --norsrc Payload LongHuyet-151-unsigned.ipa
unzip -tq LongHuyet-151-unsigned.ipa
unzip -Z1 LongHuyet-151-unsigned.ipa | grep -Fx 'Payload/Practice.app/Practice'
shasum -a 256 LongHuyet-151-unsigned.ipa > SHA256.txt
