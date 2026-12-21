"""Assemble only the offline logic. No IPA, player file, server or network."""
from pathlib import Path
import hashlib
import zipfile

root = Path(__file__).resolve().parent
out = root / "build"
out.mkdir(exist_ok=True)
modules = {"island":"island_pet151.cjs","content":"content151.cjs","skills":"pet_skills.js",
           "turn":"turn.cjs","duel":"duel.cjs","unity":"unity.cjs"}
src = ["(function(){'use strict';const api = Object.create(null);"]
for key, name in modules.items():
    raw = (root / "logic" / name).read_text(encoding="utf-8-sig")
    print(name, hashlib.sha256(raw.encode()).hexdigest())
    src += ["api." + key + "=(function(module){", raw,
            "return module.exports;})({exports:{}});"]
src += ["globalThis.PukiwoCore = Object.freeze(api);", "})();"]
test = (root / "tests.js").read_text(encoding="utf8") + ";\n" + (root / "duel-tests.js").read_text(encoding="utf8")
for name, code in [("logic", "\n".join(src)), ("tests", test)]:
    (out / (name + ".js")).write_bytes(code.encode())
    data = code.encode() + b"\0"
    rows = [",".join(map(str,data[i:i+24])) for i in range(0,len(data),24)]
    (out / (name + ".inc")).write_text(",\n".join(rows),encoding="ascii")

ui = (root / "app/duel.html").read_text(encoding="utf8")
scripts = "\n".join(src)
assert "</script" not in scripts.lower() and ui.count("/* CORE */") == 1
(out / "LongHuyet.html").write_bytes(ui.replace("/* CORE */",scripts).encode())

# A single source plug-in lets Unity select the correct device/simulator SDK.
def source(path):
    return (root / path).read_text(encoding="utf8")

native = source("PKCore.h").replace("#pragma once", "") + "\n" + source("PKCore.c") + "\n" + source("unity/PKBridge.c")
native = native.replace('#include "PKCore.h"', '').replace('#include "logic.inc"', source("build/logic.inc"))
(out / "PKWOffline.c").write_bytes(native.encode())
with zipfile.ZipFile(out / "Unity-iOS-Bridge.zip", "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("Assets/Plugins/iOS/PKWOffline.c", native.encode())
    z.writestr("Assets/PKWOffline/OfflineDuel.cs", source("unity/OfflineDuel.cs").encode())
    z.writestr("Assets/PKWOffline/Editor/LinkFramework.cs", source("unity/LinkFramework.cs").encode())
    z.writestr("README.md", source("unity/README.md").encode())
