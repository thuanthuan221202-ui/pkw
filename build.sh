#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
python3 package.py
node verify.cjs
xcrun --sdk macosx clang -Ibuild PKCore.c probe.c -framework JavaScriptCore -o build/probe
./build/probe
sdk="$(xcrun --sdk iphoneos --show-sdk-path)"
xcodebuild -version
xcrun --sdk iphoneos --show-sdk-version
xcrun --sdk iphoneos clang -isysroot "$sdk" -target arm64-apple-ios16.1 -Ibuild -Os -c PKCore.c -o build/PKCore.o
xcrun --sdk iphoneos libtool -static -o build/libPKCore.a build/PKCore.o
xcrun lipo build/libPKCore.a -verify_arch arm64
xcrun lipo -info build/libPKCore.a
xcrun --sdk iphoneos clang -isysroot "$sdk" -target arm64-apple-ios16.1 -Ibuild probe.c build/libPKCore.a -framework JavaScriptCore -o build/ios-link-check
xcrun otool -l build/ios-link-check > build/target.txt
grep -E 'minos[[:space:]]+16[.]1([.]0)?[[:space:]]*$' build/target.txt
cp PKCore.h build/
