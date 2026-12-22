"""Package only the app code. The local .pkw file never goes into this build."""
from pathlib import Path
import subprocess, sys
root=Path(__file__).resolve().parent
build=root/'build'
subprocess.run([sys.executable,'package.py'],cwd=root,check=True)
def read(path): return (root/path).read_text(encoding='utf-8')
js=read('build/logic.js').replace('globalThis.PukiwoCore =','api.mobile=(function(module){\n'+read('logic/mobile.cjs')+'\nreturn module.exports;})({exports:{}});\nglobalThis.PukiwoCore =')
assert 'api.mobile=' in js
(build/'mobile-logic.js').write_text(js,encoding='utf-8')
ui='\n;\n'.join(read('app/'+k+'.js') for k in ['battle','records','progress','hub','shop'])
assert '</script' not in (js+ui).lower()
html=read('app/mobile.html').replace('/* HUB */',read('app/hub.html')).replace('/* CORE */',js).replace('/* MOBILE */',ui)
assert html.count('<script>')==2 and 'id="home"' in html
(build/'LongHuyet.html').write_text(html,encoding='utf-8')
proj=read('Practice.xcodeproj/project.pbxproj').replace('app/Practice.swift','app/Mobile.swift').replace('dev.pkw.longhuyet.practice','dev.pkw.longhuyet.local151')
proj=proj.replace('UIInterfaceOrientationPortrait','"UIInterfaceOrientationLandscapeLeft UIInterfaceOrientationLandscapeRight"').replace('TARGETED_DEVICE_FAMILY = 1;', 'INFOPLIST_KEY_UIFileSharingEnabled = YES; INFOPLIST_KEY_LSSupportsOpeningDocumentsInPlace = YES; TARGETED_DEVICE_FAMILY = 1;')
p=root/'Mobile.xcodeproj'
p.mkdir(exist_ok=True)
(p/'project.pbxproj').write_text(proj,encoding='utf-8')
