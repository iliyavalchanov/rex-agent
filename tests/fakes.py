import atexit
import fcntl
import glob
import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = os.path.join(ROOT, "bin", "rex-agent")
CODE = os.path.join(ROOT, "bin", "rex_agent.py")


def compiled():
    """The compiled form of the code and of the parts of Python that it needs, for all tests of this process. Python looks
    for it in the home folder, and that is new and empty in each test."""
    folder = tempfile.mkdtemp()
    atexit.register(shutil.rmtree, folder, ignore_errors=True)
    env = {k: v for k, v in os.environ.items() if k != "PYTHONDONTWRITEBYTECODE"}
    subprocess.run([sys.executable, "-c", "import rex_agent"], cwd=os.path.join(ROOT, "bin"), env=dict(env, PYTHONPYCACHEPREFIX=folder), check=True)
    return folder


COMPILED = compiled()

REX = r'''#!%s
import fcntl, json, os, sys
home = os.environ["HOME"]
path = os.path.join(home, "rex.json")
lock = open(path + ".lock", "w")
fcntl.flock(lock, fcntl.LOCK_EX)
world = json.load(open(path))
loaded = json.dumps(world)
args = sys.argv[1:]
after = lambda flag: args[args.index(flag) + 1]
sessions = world["sessions"] if "sessions" in world else [{"id": "s1", "label": "s1"}]
at = lambda p: p.get("session", "s1")

def named(name):
    """The session that an argument names: by its ID, or by the ID of one of its panes."""
    return next((at(p) for p in world["panes"] if p["block"] == name), name if any(s["id"] == name for s in sessions) else "s1")

here = named(after("-s")) if "-s" in (args[:args.index("--")] if "--" in args else args) else "s1"

def view(sid="s1"):
    windows = {}
    for p in world["panes"]:
        if p["window"] is None or at(p) != sid:
            continue
        windows.setdefault(p["window"], []).append(p)
    return {"session_id": sid, "label": next((s["label"] for s in sessions if s["id"] == sid), ""), "active_window_id": world.get("active", "w0"), "touch": ["c1"] if world.get("phone") else [], "windows": [
        {"window_id": w, "label": "Window 1", "focused_block_id": next((p["block"] for p in ps if p["block"] == world.get("focused")), ps[0]["block"]), "layers": [{"kind": "tiled", "layout": world.get("layout") or {"block_id": ps[0]["block"], "rect": [0, 0, 1, 1]},
         "blocks": [{"block_id": p["block"], "label": p["label"], "creator_name": "com.superlogical.terminal", "owner": "c1"} for p in ps]}]}
        for w, ps in windows.items()]}

def info(p):
    return {"process": {"child": {"pid": p.get("child", p["pid"]), "name": p.get("host", p["runs"])}, "foreground": {"pid": p["pid"], "name": p["runs"], "argv0": p.get("argv0", p["runs"]), "cwd": p["dir"]}}, "title": {"title": p["title"]}, "size": p.get("size"),
            "program_status": {"records": [{"app": p.get("app"), "state": p["state"], "kind": p.get("kind"), "updated_at": p.get("at")}] if p["runs"] in ("claude", "codex") and p["state"] else []}}

out = {}
if args[0] == "events":
    lock.close()
    import time
    if "-s" in args:
        # A test can wait until a program listens, and can hold the events back until a file is there.
        open(os.path.join(home, "events.heard"), "a").close()
        while world.get("events_when") and not os.path.exists(os.path.join(home, world["events_when"])):
            time.sleep(0.05)
        for event in world.get("events", []):
            print(json.dumps({"type": "session_event", "payload": {"session_id": "s1", "event": event}}), flush=True)
    # With "live", a listener hears of each tab that opens in its Rex session from now on, as Rex reports it: once, when it opens.
    tabs = lambda now: {p["window"] for p in now["panes"] if p["window"] and at(p) == here}
    seen, until = tabs(world), time.time() + 60
    while time.time() < until:
        time.sleep(0.2)
        if "-s" in args and world.get("live"):
            try:
                now = tabs(json.load(open(path)))
            except (OSError, ValueError):
                continue
            for window in sorted(now - seen):
                print(json.dumps({"type": "session_event", "payload": {"session_id": here, "event": {"type": "window_created", "payload": {"window_id": window}}}}), flush=True)
            seen |= now
elif args[:2] == ["do", "-s"] and "session.close_window" in args[-1]:
    windows = [p["window"] for p in world["panes"]]
    world["panes"] = [p for p in world["panes"] if p["label"] != "rex-agent" or windows.count(p["window"]) > 1]
elif args[:2] == ["do", "-e"]:
    if "session.list" in args[2]:
        # A test can wait until a program has read the state of the agents.
        open(os.path.join(home, "looked"), "a").close()
        out = {"sessions": [{"session_id": s["id"], "view": view(s["id"]), "info": {p["block"]: info(p) for p in world["panes"] if at(p) == s["id"]}, "inputs": [
            {"session_id": s["id"], "block_id": p["block"], "window_id": p["window"], "status": info(p)["program_status"]}
            for p in world["panes"] if p["label"] == "Orchestrator" and at(p) == s["id"]]} for s in sessions]}
elif args[:2] == ["client", "ls"] and world.get("deaf"):
    sys.exit(1)
elif args[:2] == ["client", "ls"]:
    out = {"clients": [{"client_id": "c1", "info": {"kind": "app", "label": "iPhone"}, "principal": {"transport": "tailscale" if world.get("phone") else "unix"},
                        "session_ids": world.get("sees") or []}]}
elif args[0] == "-C":
    world["shown"] = args[-1]
elif args[0] == "whoami":
    out = {"session_id": named(os.environ.get("REX_BLOCK"))}
elif args[:2] == ["session", "inspect"]:
    out = view(named(args[2]))
elif args[0] == "ls":
    out = {"sessions": [{"session_id": s["id"], "label": s["label"]} for s in sessions]}
elif args[:2] == ["session", "kill"]:
    world["sessions"] = [s for s in sessions if s["id"] != args[2]]
    world["panes"] = [p for p in world["panes"] if at(p) != args[2]]
elif args[:2] == ["api", "call"] and args[-2] == "session.create":
    world["sessions"] = sessions + [{"id": "s%%d" %% (len(sessions) + 1), "label": json.loads(args[-1])["label"]}]
    out = {"session_id": "s%%d" %% (len(sessions) + 1)}
elif args[:2] == ["api", "call"] and args[-2] == "session.set_label":
    world["sessions"] = [dict(s, label=json.loads(args[-1])["label"]) if s["id"] == here else s for s in sessions]
elif args[:2] == ["api", "call"] and args[-2] == "session.transfer_window":
    move = json.loads(args[-1])
    for p in world["panes"]:
        if p["window"] == move["window_id"]:
            p["session"] = move["to_session_id"]
elif args[:2] == ["window", "new"] or args[0] == "split":
    if world.get("no_tabs"):
        sys.stderr.write("Error: the server did not answer\n")
        sys.exit(1)
    world["count"] += 1
    n = world["count"]
    command = args[args.index("--") + 1:]
    title = after("--name") if "--name" in command else "new %%d" %% n
    old = next((p for p in world["panes"] if args[0] == "split" and p["block"] == after("-b")), None)
    world["panes"].append({"block": "b%%d" %% n, "window": old["window"] if old else "w%%d" %% n, "label": "shell", "pid": 900000 + n,
                           "runs": "codex" if command[0] == "codex" else world["new_runs"], "dir": after("--cwd"), "title": title, "state": "working", "command": command,
                           "interactive": "--interactive" in args[:args.index("--")], "session": at(old) if old else here})
    out = {"block_ids": ([old["block"]] if old else []) + ["b%%d" %% n]}
elif args[:2] == ["api", "call"] and args[-2] == "session.new_split":
    split = json.loads(args[-1])
    world["count"] += 1
    old = next(p for p in world["panes"] if p["block"] == split["anchor_id"])
    world["panes"].append({"block": "b%%d" %% world["count"], "window": old["window"], "label": split["layout"]["block"]["label"], "pid": 1, "session": at(old),
                           "runs": "python", "dir": home, "title": "", "state": "idle", "split": [split["direction"], split["side"], split["focus"]], "asked": "ratio" in split})
    out = {"block_ids": ["b%%d" %% world["count"]]}
elif args[:2] == ["api", "call"] and args[-2] == "session.resize_pane":
    size = json.loads(args[-1])
    for p in world["panes"]:
        if p["label"] == "rex-agent" and p["block"] in (size["before_block_id"], size["after_block_id"]):
            p["sized"] = [size["direction"], size["before_block_id"], size["after_block_id"], size["ratio"]]
elif args[:2] == ["api", "call"] and args[-2] == "session.new_block":
    made = json.loads(args[-1])
    command = made["options"]["command"]
    world["count"] += 1
    world["panes"].append({"block": "b%%d" %% world["count"], "window": None, "label": made["label"], "pid": 900000 + world["count"], "runs": command[0], "session": here,
                           "dir": made["options"]["cwd"], "title": "new %%d" %% world["count"], "state": "idle", "command": command, "env": made["options"].get("env")})
    out = {"block_id": "b%%d" %% world["count"]}
elif args[:2] == ["api", "call"] and args[-2] == "session.list_blocks" and world.get("blank"):
    out = {}
elif args[:2] == ["api", "call"] and args[-2] == "session.list_blocks":
    out = {"blocks": [dict({"block_id": p["block"], "label": p["label"], "placement": "placed" if p["window"] else "detached"},
                           **({"window_id": p["window"]} if p["window"] else {})) for p in world["panes"] if at(p) == here]}
elif args[:2] == ["api", "call"] and args[-2] == "session.detach_block":
    next(p for p in world["panes"] if p["block"] == json.loads(args[-1])["block_id"])["window"] = None
elif args[:2] == ["api", "call"] and args[-2] == "session.move_block":
    move = json.loads(args[-1])
    # Every open list closes a new tab that holds only a list, and it can do that right before this move.
    world["panes"] = [p for p in world["panes"] if not (p.get("made") and p["label"] == "rex-agent")]
    if world.get("no_moves"):
        sys.exit("Error: not found")
    old = next(p for p in world["panes"] if p["block"] == move["anchor_block_id"])
    next(p for p in world["panes"] if p["block"] == move["block_id"]).update(window=old["window"], moved=[move["direction"], move["side"]])
elif args[:2] == ["api", "call"] and args[-2] == "session.new_window":
    world["count"] += 1
    made = json.loads(args[-1])["layout"]["block"]
    runs = (made.get("options") or {}).get("command")
    world["panes"].append(dict({"block": "b%%d" %% world["count"], "window": "w%%d" %% world["count"], "label": made["label"], "session": here, "title": "", "state": "idle"},
                               **({"pid": 900000 + world["count"], "runs": runs[0], "dir": made["options"]["cwd"], "command": runs, "env": made["options"].get("env"), "title": "new %%d" %% world["count"]}
                                  if runs and runs[0] != "/bin/sleep" else {"pid": 1, "runs": "python", "dir": home, "made": True})))
    out = {"block_ids": ["b%%d" %% world["count"]], "window_id": "w%%d" %% world["count"]}
elif args[:2] == ["api", "call"] and args[-2] == "session.set_block_label":
    label = json.loads(args[-1])
    next(p for p in world["panes"] if p["block"] == label["block_id"])["label"] = label["label"]
elif args[:2] == ["block", "rename"]:
    next(p for p in world["panes"] if p["block"] == args[-2])["label"] = args[-1]
elif args[0] == "focus":
    world["focused"] = args[-1]
elif args[:2] == ["block", "call"]:
    out = info(next(p for p in world["panes"] if p["block"] == after("-b"))).get(args[-1]) or {}
elif args[:2] == ["block", "close"]:
    if "-s" in args and any(p["block"] == args[-1] and at(p) != here for p in world["panes"]):
        # As Rex does: a pane is found only in the Rex session that holds it now.
        sys.stderr.write('Error: block target "' + args[-1] + '" not found\n')
        sys.exit(3)
    world["panes"] = [p for p in world["panes"] if p["block"] != args[-1]]
elif args[0] == "capture":
    print(world["screen"])
    # A test can let a pane change while a command works: the change comes when the command reads the screen.
    for p in world["panes"]:
        p.update((world.get("after_capture") or {}).get(p["block"]) or {})
    if world.pop("after_capture", None):
        with open(path + ".tmp", "w") as f:
            json.dump(world, f)
        os.replace(path + ".tmp", path)
    sys.exit()
elif args[0] in ("send", "send-key"):
    if "-s" in args and any(p["block"] == after("-b") and at(p) != here for p in world["panes"]):
        sys.stderr.write('Error: block target "' + after("-b") + '" not found\n')
        sys.exit(3)
    if args[0] == "send" and args[-1].startswith("-") and "--" not in args:
        # As Rex does: without -- before it, a text that begins with - is an option.
        sys.stderr.write("Error: unknown shorthand flag in " + args[-1] + "\n")
        sys.exit(2)
    if args[0] == "send" and world.get("breaks") and world["breaks"] == args[-1]:
        sys.stderr.write("Error: the server did not answer\n")
        sys.exit(1)
    if args[0] == "send-key" and world.get("stuck"):
        sys.stderr.write("Error: the server did not answer\n")
        sys.exit(1)
    world["sent"].append([args[0], after("-b"), args[-1]])
    if args[0] == "send" and args[-1] == after("-b"):
        world.setdefault("typed", []).append(sys.stdin.read())
    if args[0] == "send-key" and world["sent"][-2:-1] == [["send", after("-b"), "/exit"]]:
        # An agent that a test runs as a real process exits, as Claude Code and Codex do.
        for p in world["panes"]:
            if p["block"] == after("-b") and p.get("exits"):
                try:
                    os.kill(p["pid"], 9)
                except ProcessLookupError:
                    pass
# A command that only reads must not write, or it undoes what a test changed in the meantime.
if json.dumps(world) != loaded:
    with open(path + ".tmp", "w") as f:
        json.dump(world, f)
    os.replace(path + ".tmp", path)
print(json.dumps(out))
''' % sys.executable

CLAUDE = "#!/bin/sh\nexit 1\n"

TERMINAL = r'''import fcntl, os, sys, termios
fd = int(sys.argv[1])
pid = os.fork()
if pid == 0:
    os.setsid()
    fcntl.ioctl(fd, termios.TIOCSCTTY, 0)
    for n in (0, 1, 2):
        os.dup2(fd, n)
    os.execv("/bin/sleep", ["sleep", "600"])
print(pid)
'''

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


def bare(command):
    """The command of an agent without the options that give it the system prompt."""
    out, skip = [], 0
    for n, part in enumerate(command):
        if skip:
            skip -= 1
        elif part == "--append-system-prompt-file" or (part == "-c" and command[n + 1].startswith("developer_instructions=")):
            skip = 1
        else:
            out.append(part)
    return out


def in_terminal(command, **more):
    """Run a command with a terminal, and return its exit code and what it printed."""
    ours, theirs = os.openpty()
    proc = subprocess.Popen(command, stdin=theirs, stdout=theirs, stderr=theirs, **more)
    os.close(theirs)
    out = b""
    while True:
        try:
            data = os.read(ours, 4096)
        except OSError:
            break
        if not data:
            break
        out += data
    os.close(ours)
    return proc.wait(timeout=60), out.decode("utf-8", "replace").replace("\r\n", "\n")


def remove(folder):
    """A command that the process behind the lists started can still write here for a moment. So the folder goes at a later try."""
    for _ in range(30):
        shutil.rmtree(folder, ignore_errors=True)
        if not os.path.exists(folder):
            return
        time.sleep(0.1)


class World(unittest.TestCase):
    def setUp(self):
        self.home = os.path.realpath(tempfile.mkdtemp())
        self.addCleanup(remove, self.home)
        for name, text in (("rex", REX), ("claude", CLAUDE), ("codex", CODEX), ("curl", CURL), ("afplay", AFPLAY)):
            path = os.path.join(self.home, "tools", name)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w") as f:
                f.write(text)
            os.chmod(path, 0o755)
        tools = os.path.join(self.home, "tools")
        self.env = {"HOME": self.home, "PATH": tools + ":/usr/bin:/bin", "REX_BIN_DIR": tools, "LANG": "en_US.UTF-8",
                    "REX_BLOCK": "b0", "TERM": "xterm", "PYTHONDONTWRITEBYTECODE": "1", "PYTHONPYCACHEPREFIX": COMPILED}
        with open(os.path.join(tools, "osascript"), "w") as f:
            f.write("#!/bin/sh\n")
        os.chmod(os.path.join(tools, "osascript"), 0o755)
        # Most tests count the panes, so no session waits for the New agent button unless a test turns it on.
        os.makedirs(self.cache(""), exist_ok=True)
        with open(self.cache("spare-off"), "w"):
            pass
        self.addCleanup(self.end_share)
        self.world(0)

    def end_share(self):
        """The process behind the lists writes to the home folder, so it ends before the folder goes."""
        for path in glob.glob(self.cache("list-*.lock")):
            with open(path) as f:
                pid = f.read()
            if not pid:
                continue
            for sent in (signal.SIGTERM,) + (0,) * 50:
                try:
                    os.kill(int(pid), sent)
                except ProcessLookupError:
                    break
                time.sleep(0.1)
            else:
                os.kill(int(pid), signal.SIGKILL)

    def world(self, sessions, **more):
        panes = [{"block": "b0", "window": "w0", "label": "rex-agent", "pid": 1, "runs": "python", "dir": self.home, "title": "", "state": "idle"}]
        for n in range(1, sessions + 1):
            panes.append({"block": "b%d" % n, "window": "w%d" % n, "label": "shell", "pid": 900000 + n, "runs": "claude",
                          "dir": self.home, "title": "topic %d." % n, "state": "idle"})
        self.put(dict({"panes": panes, "count": sessions, "new_runs": "claude", "screen": "❯ ", "sent": []}, **more))

    def put(self, world):
        path = os.path.join(self.home, "rex.json")
        with open(path + ".new", "w") as f:
            json.dump(world, f)
        os.replace(path + ".new", path)

    def get(self):
        with open(os.path.join(self.home, "rex.json")) as f:
            return json.load(f)

    def stamp(self, ago=60):
        return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - ago))

    def change(self, block, **more):
        """Change one pane under the lock of the fake Rex, or a command that runs now can undo the change."""
        with open(os.path.join(self.home, "rex.json.lock"), "w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            world = self.get()
            next(p for p in world["panes"] if p["block"] == block).update(more)
            self.put(world)

    def cache(self, name):
        return os.path.join(self.home, ".cache", "rex-agent", name)

    def release(self, tag, script="exit 0\n"):
        for name, text in (("release", tag), ("new-install.sh", script)):
            with open(os.path.join(self.home, name), "w") as f:
                f.write(text)

    def claudes(self):
        return [p for p in self.get()["panes"] if p["block"] != "b0"]

    def process(self, tty=False):
        """The process ID of an agent that runs until /exit comes to its pane, or until the test ends. With `tty` it has
        a terminal of its own, and `reported` gives what was written to that terminal."""
        if tty:
            import pty

            ours, theirs = pty.openpty()
            pid = int(subprocess.run([sys.executable, "-c", TERMINAL, str(theirs)], capture_output=True, text=True, pass_fds=(theirs,)).stdout)
            os.close(theirs)
            self.addCleanup(os.close, ours)
            self.terminals = getattr(self, "terminals", {})
            self.terminals[pid] = [ours, b""]
        else:
            pid = int(subprocess.run(["/bin/sh", "-c", "/bin/sleep 600 >/dev/null 2>&1 & echo $!"], capture_output=True, text=True).stdout)

        def end():
            try:
                os.kill(pid, signal.SIGKILL)
            except ProcessLookupError:
                pass

        self.addCleanup(end)
        return pid

    def reported(self, pid):
        """What was written to the terminal of an agent that `process` started with one."""
        import select

        one = self.terminals[pid]
        while select.select([one[0]], [], [], 0)[0]:
            one[1] += os.read(one[0], 4096)
        return one[1]

    def picture(self, name):
        path = os.path.join(self.home, name)
        with open(path, "w"):
            return path

    def brief(self, pane):
        command = pane["command"]
        if command[0] == "codex":
            with open(re.search(r"read the file (\S+\.md)", command[2]).group(1)) as f:
                return f.read()
        with open(command[command.index("--append-system-prompt-file") + 1]) as f:
            return f.read()

    def spawn(self, *args, **env):
        return subprocess.Popen([sys.executable, AGENT, *args], env=dict(self.env, **env), cwd=self.home, stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

    def run_agent(self, *args, code=0, **env):
        proc = self.spawn(*args, **env)
        out, err = proc.communicate(timeout=60)
        self.assertEqual(proc.returncode, code, out + err)
        return out + err
