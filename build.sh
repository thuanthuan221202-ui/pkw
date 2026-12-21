#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python3 package.py
node verify.cjs
xcrun --sdk macosx clang -Ibuild PKCore.c probe.c -framework JavaScriptCore -o build/probe
./build/probe
xcrun --sdk macosx clang -dynamiclib build/PKWOffline.c -framework JavaScriptCore -o build/libPKBridge.dylib
dotnet build unity/BridgeTest.csproj -c Release --output build/managed
cp build/libPKBridge.dylib build/managed/
dotnet build/managed/BridgeTest.dll
sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
xcrun --sdk iphoneos clang -isysroot "$sdk" -target arm64-apple-ios16.1 -Ibuild -Os -c build/PKWOffline.c -o build/PKCore.o
xcrun --sdk iphoneos libtool -static -o build/libPKCore.a build/PKCore.o
xcrun lipo build/libPKCore.a -verify_arch arm64
xcrun lipo -info build/libPKCore.a
xcrun --sdk iphoneos clang -isysroot "$sdk" -target arm64-apple-ios16.1 -Ibuild probe.c build/libPKCore.a -framework JavaScriptCore -o build/ios-link-check
xcrun otool -l build/ios-link-check > build/target.txt
grep -E 'minos[[:space:]]+16[.]1([.]0)?[[:space:]]*$' build/target.txt
cp PKCore.h build/
if [[ "${PK_BRIDGE_ONLY:-}" == 1 ]]; then
  echo "::notice::The Unity plug-in source compiled for arm64 iOS 16.1 and linked against JavaScriptCore."
  exit 0
fi
plutil -lint Practice.xcodeproj/project.pbxproj
xcodebuild -project Practice.xcodeproj -target Practice -configuration Debug -sdk iphonesimulator \
  SYMROOT="$PWD/build/products" OBJROOT="$PWD/build/obj" build
app="$PWD/build/products/Debug-iphonesimulator/Practice.app"
test -x "$app/Practice"
cmp build/LongHuyet.html "$app/LongHuyet.html"
test "$(plutil -extract MinimumOSVersion raw "$app/Info.plist")" = "16.1"
ditto -c -k --keepParent "$app" build/Practice-simulator.zip
if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
  python3 simulator_test.py "$app"
fi
