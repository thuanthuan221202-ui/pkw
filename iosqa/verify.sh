#!/bin/bash
set -eu
mkdir -p build/Probe.app
app="$PWD/build/Probe.app"
arch=$(uname -m)
xcrun --sdk iphonesimulator clang -isysroot "$(xcrun --sdk iphonesimulator --show-sdk-path)" \
 -target "$arch-apple-ios16.1-simulator" -fobjc-arc -fblocks iosqa/Probe.m \
 -framework Foundation -framework CoreFoundation -framework UIKit -framework JavaScriptCore -framework WebKit -lz -o "$app/Probe"
python3 - <<'PY'
import plistlib
app=dict(CFBundleExecutable='Probe',CFBundleName='Probe',CFBundleIdentifier='local.offline.probe',
  CFBundleVersion='1',CFBundleShortVersionString='1.0',CFBundlePackageType='APPL',
  LSRequiresIPhoneOS=True,CFBundleSupportedPlatforms=['iPhoneSimulator'],MinimumOSVersion='16.1',
  UIDeviceFamily=[1],UILaunchScreen={},
  UIApplicationSceneManifest=dict(UIApplicationSupportsMultipleScenes=False,
    UISceneConfigurations={'UIWindowSceneSessionRoleApplication':[dict(UISceneConfigurationName='Default Configuration',UISceneDelegateClassName='ProbeScene')]}))
with open('build/Probe.app/Info.plist','wb') as f:plistlib.dump(app,f)
PY
cat > "$app/Panel.html" <<'HTML'
<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';base-uri 'none';form-action 'none';connect-src 'none'">
<title>Pending</title>
<script>
(async()=>{
 const bridge=window.webkit.messageHandlers.localPanel;
 const get=()=>bridge.postMessage({method:'GET'});
 if((await get()).value!==17)throw Error();
 if((await bridge.postMessage({method:'POST',value:93})).status!==200)throw Error();
 if((await get()).value!==93)throw Error();
 document.title='Good';
})().catch(()=>document.title='Bad')
</script>
HTML
codesign --sign - "$app"
xcrun simctl list devices available -j > build/dev.json
udid=$(python3 - <<'PY'
import json,sys
dev=json.load(open('build/dev.json'))['devices']
options=[]
for runtime,rows in dev.items():
    if 'SimRuntime.iOS-' not in runtime: continue
    version=tuple(map(int,runtime.split('iOS-')[1].split('-')))
    for d in rows:
        if d['name'].startswith('iPhone') and version>=(16,1):
            options.append((d['name']!='iPhone 13 Pro',version,d['name'],d['udid']))
if not options:sys.exit('No iOS simulator available')
_,version,name,uid=min(options)
print(name,'iOS',version,file=sys.stderr)
print(uid)
PY
)
xcrun simctl boot "$udid" || xcrun simctl bootstatus "$udid" -b
xcrun simctl bootstatus "$udid"
xcrun simctl install "$udid" "$app"
xcrun simctl launch "$udid" local.offline.probe
root=$(xcrun simctl get_app_container "$udid" local.offline.probe data)
file="$root/Documents/status.txt"
for i in {1..75}; do
  if test -f "$file"; then
    if grep -q 'PASS simulator' "$file"; then cat "$file"; exit 0; fi
    if grep -q 'FAIL ' "$file"; then cat "$file"; exit 1; fi
  fi
  sleep 1
done
if test -f "$file"; then cat "$file"; fi
exit 1
