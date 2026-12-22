#!/bin/bash
set -eu
mkdir -p build
common=(-fobjc-arc -fblocks -Os -framework Foundation -framework JavaScriptCore -framework CoreFoundation -lz)
xcrun --sdk macosx clang -isysroot "$(xcrun --sdk macosx --show-sdk-path)" native151/Host.m "${common[@]}" -o build/test-host
(cd build && python3 ../native151/smoke.py)
xcrun --sdk iphoneos clang -target arm64-apple-ios16.1 -isysroot "$(xcrun --sdk iphoneos --show-sdk-path)" native151/Host.m "${common[@]}" -framework UIKit -framework WebKit -Wl,-rpath,@executable_path/Frameworks -o build/LocalUnityHost
cd build
xcrun lipo LocalUnityHost -verify_arch arm64
xcrun vtool -show-build LocalUnityHost | tee target.txt
grep -Eq 'platform[[:space:]]+IOS([[:space:]]|$)' target.txt
grep -Eq 'minos[[:space:]]+16\.1([[:space:]]|$)' target.txt
shasum -a 256 LocalUnityHost | tee SHA256.txt
# Reproducible transfer of the public host alone (no game files in CI).
python3 - <<'PY'
import base64,zlib,pathlib
s=base64.b64encode(zlib.compress(pathlib.Path('LocalUnityHost').read_bytes(),9)).decode()
for i in range(0,len(s),500):
    print('HOST_%05d_%s'%(i,s[i:i+500]))
PY
