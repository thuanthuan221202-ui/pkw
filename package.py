"""Assemble only the offline logic. No IPA, player file, server or network."""
from pathlib import Path
import hashlib
import json

root = Path(__file__).resolve().parent
out = root / "build"
out.mkdir(exist_ok=True)
modules = {"island":"island_pet151.cjs","content":"content151.cjs","skills":"pet_skills.js"}
src = ["(function(){'use strict';const api = Object.create(null);"]
for key, name in modules.items():
    raw = (root / "logic" / name).read_text(encoding="utf-8-sig")
    print(name, hashlib.sha256(raw.encode()).hexdigest())
    src += ["api." + key + "=(function(module){", raw,
            "return module.exports;})({exports:{}});"]
src += ["globalThis.PukiwoCore = Object.freeze(api);", "})();"]
test = (root / "tests.js").read_text(encoding="utf8")
for name, code in [("logic", "\n".join(src)), ("tests", test)]:
    (out / (name + ".js")).write_bytes(code.encode())
    data = code.encode() + b"\0"
    rows = [",".join(map(str,data[i:i+24])) for i in range(0,len(data),24)]
    (out / (name + ".inc")).write_text(",\n".join(rows),encoding="ascii")
