"""Integration check using a new, disposable simulator on GitHub Actions."""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

def sim(*args, timeout=90):
    return subprocess.check_output(["xcrun", "simctl", *args], text=True,
                                   timeout=timeout).strip()

def wait_for_turn(path, expected):
    for _ in range(90):
        if path.exists():
            frame = json.loads(path.read_text(encoding="utf8"))
            if frame["round"] == expected:
                assert len(frame["grid"]) == 8 and all(len(r) == 8 for r in frame["grid"])
                assert frame["boss"]["hp"] < frame["boss"]["mhp"]
                assert any(e["id"] == 78 and e["count"] >= 2*expected for e in frame["player"]["a_stt"])
                return frame
        time.sleep(1)
    raise RuntimeError(f"Did not see saved turn {expected}")

def run():
    assert os.environ.get("GITHUB_ACTIONS") == "true"
    runtimes = [r for r in json.loads(sim("list","runtimes","-j"))["runtimes"]
                if r.get("isAvailable") and ".iOS-" in r["identifier"]]
    if not runtimes:
        raise RuntimeError("No compatible simulator runtime installed")
    version = lambda r: tuple(map(int,r["version"].split(".")))
    runtime = max(runtimes, key=version)
    device = "iPhone 13 Pro"
    udid = sim("create","OfflinePracticeCI",device,runtime["identifier"])
    assert re.fullmatch(r"[0-9A-Fa-f-]{36}",udid)
    bundle = "dev.pkw.longhuyet.practice"
    try:
        sim("boot",udid)
        sim("bootstatus",udid,"-b",timeout=240)
        sim("install",udid,sys.argv[1])
        container = Path(sim("get_app_container",udid,bundle,"data"))
        save = container / "Library/Application Support/duel-v1.json"
        assert not save.exists()
        sim("launch",udid,bundle,"--practice-smoke")
        first = wait_for_turn(save,1)
        sim("terminate",udid,bundle)
        sim("launch",udid,bundle,"--practice-smoke")
        second = wait_for_turn(save,2)
        assert second["grid"] != first["grid"]
        sim("terminate",udid,bundle)
        report = {"device":device, "runtime":runtime["version"], "saved_turns":[1,2],
                  "resume":True, "board_cells":64, "native_save":True}
        print(report)
        Path("build/simulator-check.json").write_text(json.dumps(report,indent=2))
        print("::notice::"+device+" simulator iOS "+runtime["version"]+" saved turn 1 and resumed to turn 2")
    finally:
        sim("delete",udid)

if __name__ == "__main__":
    try:
        run()
    except Exception as err:
        print("::error::Simulator check "+type(err).__name__+" "+str(err)[:300])
        raise
