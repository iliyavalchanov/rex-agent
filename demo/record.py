#!/usr/bin/env python3
"""Take the pictures of the demo workspace from the Rex window: `record.py FOLDER`, or `record.py FOLDER clips` for the two clips alone. It waits until nobody uses the Mac,
and it stops when somebody does. The frames of a clip come with the seconds that each one stays, in FOLDER/NAME.json."""
import json
import os
import re
import subprocess
import sys
import time

import setup

GO = os.path.expanduser("~/.cache/rex-agent/go.json")
SIDEBAR = 468
WINDOW = """import CoreGraphics
let all = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as! [[String: Any]]
for w in all where (w["kCGWindowOwnerName"] as? String) == "Rex" && (w["kCGWindowLayer"] as? Int) == 0 { print(w["kCGWindowNumber"]!) }
"""


def out(*command):
    return subprocess.run(command, capture_output=True, text=True).stdout


def idle():
    return int(re.search(r'"HIDIdleTime" = (\d+)', out("ioreg", "-c", "IOHIDSystem")).group(1)) / 1e9


def ready():
    front = out("osascript", "-e", 'tell application "System Events" to name of first process whose frontmost is true').strip()
    return front == "Rex" and idle() >= 20 and '"CGSSessionScreenIsLocked"=Yes' not in out("ioreg", "-n", "Root", "-d1")


def see(session, place):
    os.makedirs(os.path.dirname(GO), exist_ok=True)
    with open(GO, "w") as f:
        json.dump({"session_id": session, "window_id": place[0], "block_id": place[1]}, f)
    subprocess.run(["osascript", "-e", 'tell application "Rex" to perform "rex_agent_go"'], capture_output=True)


def sidebar(rec):
    """The pictures are for a window with the sidebar. Without it, the one pane of this tab is wider."""
    rec.go("resumed")
    size = json.loads(out("rex", "block", "call", "-s", rec.session, "-b", rec.places["resumed"][1], "size"))
    return size["columns"] * size["cell_width_px"] <= 3024 - SIDEBAR


class Recorder:
    def __init__(self, folder, window):
        self.folder, self.window, self.frames = folder, window, []
        with open(setup.PLACES) as f:
            found = json.load(f)
        self.session, self.places = found["session_id"], found["places"]

    def go(self, key, wait=3.2):
        see(self.session, self.places[key])
        time.sleep(wait)

    def shot(self, name):
        if idle() < 1:
            raise KeyboardInterrupt
        # The sidebar of Rex names the real sessions, so no picture keeps it.
        whole = os.path.join(self.folder, "whole.png")
        try:
            subprocess.run(["screencapture", "-x", "-o", "-l", self.window, whole], check=True)
            subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", whole, "-vf", "crop=iw-%d:ih:%d:0" % (SIDEBAR, SIDEBAR),
                            "-frames:v", "1", os.path.join(self.folder, name + ".png")], check=True)
        finally:
            if os.path.exists(whole):
                os.remove(whole)

    def frame(self, clip, seconds, wait=0.35):
        time.sleep(wait)
        name = "%s-%03d" % (clip, len(self.frames))
        self.shot(name)
        self.frames.append([name, seconds])

    def save(self, clip):
        setup.write(os.path.join(self.folder, clip + ".json"), self.frames)
        self.frames = []

    def send(self, key, text):
        setup.rex("send", "-s", self.session, "-b", self.places[key][1], text)

    def agents(self, *more, steers="idle"):
        """Put more sessions in the list, with a state and marks for each, and the state of the orchestrator."""
        with open(setup.DATA) as f:
            data = json.load(f)
        data["sessions"] = [s for s in data["sessions"] if s["rex"]] + [dict(one, rex=None) for one in more]
        data["inputs"] = setup.steers(steers, 1)
        setup.write(setup.DATA, data)
        self.send("orchestrator-list", "\x0c")

    def top(self, key):
        """Select the first line of a list, the one of the orchestrator."""
        self.send(key, "k" * 12)


def orchestrate(rec):
    clip, body = "orchestrate", setup.SCENES["orchestrator"]["body"]
    stage = lambda **more: setup.write(setup.STAGE, more)
    open_now = []

    def show(*more, steers="idle"):
        open_now[:] = more
        rec.agents(*more, steers=steers)

    def ask(lines, pause):
        text = body[lines][1]
        for end in list(range(4, len(text), 4)) + [len(text)]:
            stage(lines=lines, typed=text[:end])
            rec.frame(clip, 0.11, 0.12)
        rec.frames[-1][1] = 0.6
        stage(lines=lines + 1, work="Working… (%ds)" % pause)
        show(*open_now, steers="working")
        rec.frame(clip, 0.7, 0.8)

    def one(name, topic, state, age, agent="claude", **more):
        return dict({"name": name, "topic": topic, "state": state, "age_seconds": age, "agent": agent}, **more)

    gift = lambda age: one("gift-cards", "Add gift cards to the checkout", "working", age)
    tax = lambda state, age, **more: one("tax-rounding", "Fix the tax rounding", state, age, **more)
    docs = lambda state, age, **more: one("api-docs", "Examples for the API docs", state, age, "codex", **more)
    ship = {"ship": {"branch": "work"}}
    stage()
    show()
    # The pointer comes to the first line, and the click there opens the orchestrator.
    rec.go("before")
    rec.frame(clip, 1.6)
    rec.top("before-list")
    rec.frame(clip, 0.5, 0.8)
    rec.top("orchestrator-list")
    rec.go("orchestrator")
    rec.frame(clip, 1.2)
    ask(0, 3)
    stage(lines=2, work="Working… (6s)")
    show(gift(2), tax("working", 2), docs("working", 1), steers="working")
    rec.frame(clip, 1.5, 0.8)
    stage(lines=3)
    show(*open_now)
    rec.frame(clip, 2.2, 0.8)
    show(gift(540), tax("done", 120, **ship), docs("done", 45, **ship))
    rec.frame(clip, 1.4, 0.8)
    ask(3, 2)
    stage(lines=5, work="Working… (4s)")
    rec.frame(clip, 0.8)
    stage(lines=6)
    show(*open_now)
    rec.frame(clip, 3.6, 0.8)
    ask(6, 2)
    stage(lines=8, work="Working… (5s)")
    show(gift(600), tax("working", 2), docs("working", 1), steers="working")
    rec.frame(clip, 1.4, 0.8)
    stage(lines=9)
    show(*open_now)
    rec.frame(clip, 1.6, 0.8)
    show(gift(720), tax("done", 8, merged=True), docs("done", 4, merged=True))
    rec.frame(clip, 3.0, 0.8)
    rec.save(clip)
    stage()
    rec.agents()


def sessions(rec):
    clip, key = "sessions", "orchestrator-list"
    rec.frame(clip, 1.2, 1.0)
    rec.send(key, "l")
    rec.frame(clip, 1.8, 2.0)
    for letter in "pricing":
        rec.send(key, letter)
        rec.frame(clip, 0.14, 0.45)
    rec.frames[-1][1] = 1.5
    for _ in range(2):
        rec.send(key, "\033[B")
        rec.frame(clip, 0.5)
    rec.frames[-1][1] = 1.6
    rec.send(key, "\033")
    rec.go("resumed")
    rec.frame(clip, 3.6)
    rec.save(clip)


def main():
    folder = os.path.abspath(sys.argv[1])
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "window.swift"), "w") as f:
        f.write(WINDOW)
    tool = os.path.join(folder, "window")
    subprocess.run(["swiftc", "-O", os.path.join(folder, "window.swift"), "-o", tool], check=True)
    for _ in range(7000):
        if ready():
            break
        time.sleep(5)
    else:
        sys.exit("Somebody used the Mac the whole time. Nothing was recorded.")
    awake = subprocess.Popen(["caffeinate", "-d", "-t", "600"])
    mine = json.loads(out("rex", "whoami", "--json"))["session_id"]
    view = json.loads(out("rex", "session", "inspect", mine, "--json"))
    back = next([w["window_id"], w["focused_block_id"]] for w in view["windows"] if w["window_id"] == view["active_window_id"])
    problem = 0
    with setup.unsorted():
        try:
            setup.up()
            rec = Recorder(folder, out(tool).split()[0])
            if not sidebar(rec):
                sys.exit("Show the sidebar of Rex first. The pictures are for a window with it.")
            for key in ("followup", "investor", "before", "orchestrator", "resumed", "phone"):
                rec.go(key, 2.5)
            for name, key in () if "clips" in sys.argv else (("s0", "flaky"), ("s_api", "followup"), ("s_docs", "investor"), ("phone", "phone")):
                rec.go(key)
                rec.shot(name)
            rec.go("orchestrator")
            orchestrate(rec)
            sessions(rec)
        except KeyboardInterrupt:
            problem = "Somebody used the Mac, so the recording stopped."
        finally:
            see(mine, back)
            setup.down()
            awake.terminate()
    sys.exit(problem)


if __name__ == "__main__":
    main()
