#!/usr/bin/env python3
import json
import os
import shutil
import subprocess
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STATE = os.path.join(HERE, ".state")
DATA = os.path.join(STATE, "sessions.json")
PY = sys.executable
REX = os.path.join(os.environ.get("REX_BIN_DIR") or "", "rex")
if not os.path.isfile(REX):
    REX = shutil.which("rex") or "rex"
SHELL = "com.superlogical.terminal.shell"
LABEL = "demo"

sys.path.insert(0, HERE)
from pane import SCENES  # noqa: E402

TABS = [
    ("Product + Hiring", ["flaky", "react", "applicants"], [0.3333, 0.5]),
    ("Sales", ["pitch", "contract", "followup"], [0.3333, 0.5]),
    ("Writing", ["investor", "blog"], [0.6667]),
]
ROWS = {
    "followup": ("sales-7c", "needs you", "permission", 70),
    "flaky": ("shop-3f", "done", None, 3 * 60),
    "applicants": ("hiring-a2", "done", None, 18 * 60),
    "investor": ("reports-5b", "working", None, 150),
    "pitch": ("sales-1e", "working", None, 245),
    "react": ("shop-d9", "working", None, 400),
    "contract": ("legal-c4", "idle", None, 2 * 3600),
    "blog": ("blog-08", "idle", None, 9 * 3600),
}
SHIP = {"flaky": "fix/cart-fixture"}


def rex(*args):
    r = subprocess.run([REX, *args], capture_output=True, text=True, timeout=20)
    if r.returncode != 0:
        sys.exit("rex %s: %s" % (" ".join(args[:3]), r.stderr.strip()))
    return r.stdout


def call(session, method, payload):
    return json.loads(rex("api", "call", "-s", session, method, json.dumps(payload)))


def pane(key):
    return [PY, os.path.join(HERE, "pane.py"), key]


def up():
    os.makedirs(STATE, exist_ok=True)
    rows, session, anchors = [], None, []
    for index, (tab, keys, ratios) in enumerate(TABS, 1):
        if session is None:
            made = json.loads(rex("new", LABEL, "--window", tab, "--shell=none", "--json", "--", *pane(keys[0])))
            session = made["session_id"]
            window, first = made["initial_windows"][0]["window_id"], made["initial_windows"][0]["block_ids"][0]
        else:
            before = {w["window_id"] for w in json.loads(rex("session", "inspect", session, "--json"))["windows"]}
            rex("window", "new", "-s", session, tab, "--shell=none", "--focus=false", "--", *pane(keys[0]))
            view = json.loads(rex("session", "inspect", session, "--json"))
            new = next(w for w in view["windows"] if w["window_id"] not in before)
            window, first = new["window_id"], new["layers"][0]["blocks"][0]["block_id"]
        rex("block", "rename", "-s", session, first, SCENES[keys[0]]["title"])
        blocks = [first]
        for key, ratio in zip(keys[1:], ratios):
            made = call(session, "session.new_split", {
                "anchor_id": blocks[-1], "direction": "horizontal", "side": "after", "ratio": ratio, "focus": False,
                "layout": {"block": {"flavor": SHELL, "label": SCENES[key]["title"], "options": {"command": pane(key)}}}})
            blocks.append(made["block_ids"][0])
        places = ["left", "middle", "bottom right"] if len(keys) == 3 else ["left", "bottom right"]
        for key, block, place in zip(keys, blocks, places):
            name, state, kind, seconds = ROWS[key]
            rows.append({"name": name, "agent": SCENES[key].get("agent", "claude"), "topic": SCENES[key]["title"], "state": state, "kind": kind, "age_seconds": seconds,
                         "ship": {"branch": SHIP[key]} if key in SHIP else None,
                         "rex": {"session_id": session, "session_label": LABEL, "window_id": window, "tab": index,
                                 "tab_label": tab, "block_id": block, "pane_label": SCENES[key]["title"], "position": place}})
        anchors.append(blocks[-1])
    with open(DATA, "w") as f:
        reset = time.time() + 3 * 86400
        json.dump({"session_id": session, "sessions": rows, "limits": {"fetched_at": None, "windows": [
            {"name": "week", "percent": 42, "resets_at": reset}, {"name": "Fable", "percent": 31, "resets_at": reset}]},
            "codex_limits": {"fetched_at": None, "windows": [{"name": "week", "percent": 18, "resets_at": reset + 86400}]}}, f, indent=1)
    lists = []
    for anchor in anchors:
        made = call(session, "session.new_split", {
            "anchor_id": anchor, "direction": "vertical", "side": "before", "ratio": 0.43, "focus": False,
            "layout": {"block": {"flavor": SHELL, "label": "rex-agent", "options": {"command": [
                "/usr/bin/env", "REX_AGENT_DEMO=" + DATA, PY, os.path.join(ROOT, "bin", "rex-agent"), "ui"]}}}})
        lists.append(made["block_ids"][0])
    if not alone(session, lists):
        down()
        sys.exit("The installed list is still in a tab of the demo. It shows real sessions, so do not record.")
    print(session)


def alone(session, lists):
    """An installed rex-agent opens its own list in each new tab. Close those, and wait until none comes back."""
    quiet = time.time()
    for _ in range(60):
        view = json.loads(rex("session", "inspect", session, "--json"))
        extra = [b["block_id"] for w in view["windows"] for layer in w["layers"] for b in layer["blocks"]
                 if b.get("label") == "rex-agent" and b["block_id"] not in lists]
        for block in extra:
            subprocess.run([REX, "block", "close", "-s", session, block], capture_output=True)
            quiet = time.time()
        if time.time() - quiet > 6:
            return True
        time.sleep(0.3)
    return False


def down():
    subprocess.run([REX, "kill", LABEL], capture_output=True)
    shutil.rmtree(STATE, ignore_errors=True)


if __name__ == "__main__":
    {"up": up, "down": down}[sys.argv[1] if len(sys.argv) > 1 else "up"]()
