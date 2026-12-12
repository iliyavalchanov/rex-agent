import json
import os
import subprocess
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = os.path.join(ROOT, "bin", "rex-agent")

REX = r'''#!%s
import fcntl, json, os, sys
home = os.environ["HOME"]
path = os.path.join(home, "rex.json")
lock = open(path + ".lock", "w")
fcntl.flock(lock, fcntl.LOCK_EX)
world = json.load(open(path))
args = sys.argv[1:]
after = lambda flag: args[args.index(flag) + 1]

def view():
    windows = {}
    for p in world["panes"]:
        windows.setdefault(p["window"], []).append(p)
    return {"session_id": "s1", "active_window_id": "w0", "windows": [
        {"window_id": w, "label": "Window 1", "focused_block_id": ps[0]["block"], "layers": [{"kind": "tiled", "layout": {"block_id": ps[0]["block"], "rect": [0, 0, 1, 1]},
         "blocks": [{"block_id": p["block"], "label": p["label"], "creator_name": "com.superlogical.terminal"} for p in ps]}]}
        for w, ps in windows.items()]}

def info(p):
    return {"process": {"foreground": {"pid": p["pid"], "argv0": p["runs"], "cwd": p["dir"]}}, "title": {"title": p["title"]},
            "program_status": {"records": [{"state": p["state"], "kind": p.get("kind")}] if p["runs"] in ("claude", "codex") else []}}

out = {}
if args[0] == "events":
    lock.close()
    import time
    time.sleep(60)
elif args[:2] == ["do", "-e"]:
    if "session.list" in args[2]:
        out = {"sessions": [{"view": view(), "info": {p["block"]: info(p) for p in world["panes"]}}]}
elif args[0] == "whoami":
    out = {"session_id": "s1"}
elif args[:2] == ["session", "inspect"]:
    out = view()
elif args[0] == "ls":
    out = {"sessions": [{"session_id": "s1"}]}
elif args[:2] == ["window", "new"] or args[0] == "split":
    world["count"] += 1
    n = world["count"]
    command = args[args.index("--") + 1:]
    title = after("--name") if "--name" in command else "new %%d" %% n
    old = next((p for p in world["panes"] if args[0] == "split" and p["block"] == after("-b")), None)
    world["panes"].append({"block": "b%%d" %% n, "window": old["window"] if old else "w%%d" %% n, "label": "shell", "pid": 900000 + n,
                           "runs": "codex" if command[0] == "codex" else world["new_runs"], "dir": after("--cwd"), "title": title, "state": "working", "command": command})
    out = {"block_ids": ([old["block"]] if old else []) + ["b%%d" %% n]}
elif args[:2] == ["api", "call"] and args[-2] == "session.new_split":
    split = json.loads(args[-1])
    world["count"] += 1
    old = next(p for p in world["panes"] if p["block"] == split["anchor_id"])
    world["panes"].append({"block": "b%%d" %% world["count"], "window": old["window"], "label": split["layout"]["block"]["label"], "pid": 1,
                           "runs": "python", "dir": home, "title": "", "state": "idle", "split": [split["direction"], split["side"], split["focus"]]})
elif args[:2] == ["block", "close"]:
    world["panes"] = [p for p in world["panes"] if p["block"] != args[-1]]
elif args[0] == "capture":
    print(world["screen"])
    sys.exit()
elif args[0] in ("send", "send-key"):
    world["sent"].append([args[0], after("-b"), args[-1]])
json.dump(world, open(path, "w"))
print(json.dumps(out))
''' % sys.executable

CLAUDE = r'''#!%s
import json, os, subprocess, sys
home, text = os.environ["HOME"], sys.stdin.read()
with open(os.path.join(home, "claude.jsonl"), "a") as f:
    f.write(json.dumps({"args": sys.argv[1:], "text": text, "cwd": os.getcwd(), "chat": os.environ.get("REX_AGENT_CHAT")}) + "\n")
if "--resume" in sys.argv and "gone" in sys.argv:
    print("No conversation found with session ID: gone", file=sys.stderr)
    sys.exit(1)
if "wait here" in text:
    import time
    time.sleep(60)
command = "rex-agent queue"
print(json.dumps({"type": "assistant", "message": {"content": [{"type": "tool_use", "name": "Bash", "input": {"command": command}}]}}), flush=True)
print(json.dumps({"type": "result", "subtype": "success", "session_id": "c1", "result": "All quiet.\x1b[2J"}))
''' % sys.executable


CODEX = "#!/bin/sh\necho codex-cli 0.177.3\n"

AFPLAY = '#!/bin/sh\necho "$*" >> "$HOME/played"\n'

CURL = r'''#!/bin/sh
echo "$*" >> "$HOME/curl.calls"
for last; do :; done
case "$last" in
  */releases/latest) [ -f "$HOME/release" ] || exit 6; printf 'https://github.com/x/y/releases/tag/%s' "$(cat "$HOME/release")" ;;
  */install.sh) while [ "$1" != "-o" ]; do shift; done; cp "$HOME/new-install.sh" "$2" ;;
  *) exit 22 ;;
esac
'''


class World(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True) if sys.version_info >= (3, 10) else tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = os.path.realpath(tmp.name)
        for name, text in (("rex", REX), ("claude", CLAUDE), ("codex", CODEX), ("curl", CURL), ("afplay", AFPLAY)):
            path = os.path.join(self.home, "tools", name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w") as f:
                f.write(text)
            os.chmod(path, 0o755)
        tools = os.path.join(self.home, "tools")
        self.env = {"HOME": self.home, "PATH": tools + ":/usr/bin:/bin", "REX_BIN_DIR": tools, "LANG": "en_US.UTF-8",
                    "REX_BLOCK": "b0", "TERM": "xterm"}
        with open(os.path.join(tools, "osascript"), "w") as f:
            f.write("#!/bin/sh\n")
        os.chmod(os.path.join(tools, "osascript"), 0o755)
        self.world(0)

    def world(self, sessions, **more):
        panes = [{"block": "b0", "window": "w0", "label": "rex-agent", "pid": 1, "runs": "python", "dir": self.home, "title": "", "state": "idle"}]
        for n in range(1, sessions + 1):
            panes.append({"block": "b%d" % n, "window": "w%d" % n, "label": "shell", "pid": 900000 + n, "runs": "claude",
                          "dir": self.home, "title": "topic %d." % n, "state": "idle"})
        self.put(dict({"panes": panes, "count": sessions, "new_runs": "claude", "screen": "❯ ", "sent": []}, **more))

    def put(self, world):
        with open(os.path.join(self.home, "rex.json"), "w") as f:
            json.dump(world, f)

    def get(self):
        with open(os.path.join(self.home, "rex.json")) as f:
            return json.load(f)

    def cache(self, name):
        return os.path.join(self.home, ".cache", "rex-agent", name)

    def release(self, tag, script="exit 0\n"):
        for name, text in (("release", tag), ("new-install.sh", script)):
            with open(os.path.join(self.home, name), "w") as f:
                f.write(text)

    def claudes(self):
        return [p for p in self.get()["panes"] if p["block"] != "b0"]

    def calls(self):
        with open(os.path.join(self.home, "claude.jsonl")) as f:
            return [c for c in map(json.loads, f) if c["chat"]]

    def spawn(self, *args, **env):
        return subprocess.Popen([sys.executable, AGENT, *args], env=dict(self.env, **env), cwd=self.home, stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

    def run_agent(self, *args, code=0, **env):
        proc = self.spawn(*args, **env)
        out, err = proc.communicate(timeout=60)
        self.assertEqual(proc.returncode, code, out + err)
        return out + err
