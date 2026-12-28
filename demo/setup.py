#!/usr/bin/env python3
"""The demo workspace: a Rex session with made-up agents, for the pictures and the videos of the site. `up` opens it and `down` closes it."""
import contextlib
import fcntl
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import uuid

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
STATE = os.path.join(HERE, ".state")
DATA = os.path.join(STATE, "sessions.json")
MARKS = os.path.join(STATE, "marks.json")
STAGE = os.path.join(STATE, "stage.json")
PLACES = os.path.join(STATE, "places.json")
# Outside this repository, or every made-up project gets its name.
FAKE_HOME = os.path.join(os.path.realpath(tempfile.gettempdir()), "rex-agent-demo-home")
PY = sys.executable
AGENT = os.path.join(ROOT, "bin", "rex-agent")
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

# Days ago, agent, project, title, what the user asked, what the agent answered.
CLOSED = [
    (0.1, "claude", "shop", "Free shipping above 50 euro", "add free shipping above 50 euro", "The cart shows the rule now, and the checkout applies it."),
    (0.2, "codex", "shop", "Slow product search", "the product search takes 2 seconds", "An index on the name column cut it to 80 ms."),
    (0.3, "claude", "sales", "Reply to the Kelvane questions", "answer the five questions from Kelvane Tools", "The draft answers each question in one paragraph. Their question on pricing needs your number."),
    (1.1, "claude", "blog", "Outline: why we dropped the seat minimum", "outline a post on why we dropped the minimum of 5 seats", "The outline has four parts and opens with the interviews."),
    (1.2, "codex", "website", "Broken layout on small phones", "the header breaks on small phones", "The logo had a fixed width."),
    (2.2, "claude", "hiring", "Interview plan for the backend role", "write the interview plan", "The plan has three rounds and a scorecard."),
    (3.1, "claude", "finance", "Invoices without a match", "match the bank export with the invoices", "Four payments have no invoice."),
    (3.3, "codex", "shop", "Retry failed webhooks", "webhooks are lost when the server restarts", "Failed calls go to a queue now."),
    (5.2, "claude", "sales", "Pilot offer for Halden Foods", "draft the pilot offer", "The offer has two pages. The pricing table has three rows."),
    (9.0, "claude", "website", "Pricing page: new headline", "give me ten headlines for the pricing page", "The strongest one names the number of people."),
    (12.0, "codex", "website", "Pricing table on mobile", "make the pricing table work on a phone", "The table turns into cards below 600 px."),
    (16.0, "claude", "legal", "Data processing terms", "compare our terms with the template of the customer", "Three clauses differ."),
    (22.0, "claude", "travel", "Two days in Lisbon", "plan two days in Lisbon with my parents", "The plan keeps each walk below 2 km."),
    (41.0, "claude", "pricing", "Pricing page: seats or usage", "we lose small teams on the pricing page. compare a price per seat with a price per use", "9 of the 12 teams stopped at the minimum of 5 seats."),
    (47.0, "codex", "shop", "Move images to the new bucket", "move the product images", "All 4,120 images are copied and checked."),
    (55.0, "claude", "finance", "Budget for next year", "build the budget from last year's costs", "The sheet has one tab per team."),
    (68.0, "claude", "shop", "Calendar sync drops events", "some events do not arrive in the calendar", "The time zone was wrong for all-day events."),
    (80.0, "codex", "website", "Faster first load", "the home page loads slowly", "Two fonts blocked the first paint."),
]


@contextlib.contextmanager
def unsorted():
    """An installed rex-agent moves each tab with an agent to the Rex session of its project, also a tab of the demo. It needs this lock for that."""
    path = os.path.expanduser("~/.cache/rex-agent/sort.lock")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "a") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        yield


def rex(*args):
    r = subprocess.run([REX, *args], capture_output=True, text=True, timeout=20)
    if r.returncode != 0:
        sys.exit("rex %s: %s" % (" ".join(args[:3]), r.stderr.strip()))
    return r.stdout


def call(session, method, payload):
    return json.loads(rex("api", "call", "-s", session, method, json.dumps(payload)))


def pane(key):
    return [PY, os.path.join(HERE, "pane.py"), key]


def lister(data):
    """A list that reads made-up sessions, with a home folder of its own, so that it can show no real one."""
    return ["/usr/bin/env", "HOME=" + FAKE_HOME, "REX_AGENT_DEMO=" + data, "REX_AGENT_DEMO_HISTORY=1", PY, AGENT, "ui"]


def write(path, data):
    with open(path + ".part", "w") as f:
        json.dump(data, f, indent=1)
    os.replace(path + ".part", path)


def closed():
    """The made-up earlier sessions, in the files that Claude Code and Codex would write, and their index."""
    shutil.rmtree(FAKE_HOME, ignore_errors=True)
    for agent in ("claude", "codex"):
        path = os.path.join(FAKE_HOME, ".local", "bin", agent)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.write("#!/bin/sh\nexit 1\n")
        os.chmod(path, 0o755)
    for days, agent, project, title, asked, answer in CLOSED:
        at = time.time() - days * 86400
        stamp, cwd, sid = time.strftime("%Y-%m-%dT%H:%M:%S.000Z", time.gmtime(at)), os.path.join(FAKE_HOME, project), str(uuid.uuid4())
        os.makedirs(cwd, exist_ok=True)
        if agent == "claude":
            path = os.path.join(FAKE_HOME, ".claude", "projects", project, sid + ".jsonl")
            lines = [{"type": "user", "timestamp": stamp, "cwd": cwd, "message": {"role": "user", "content": asked}},
                     {"type": "assistant", "timestamp": stamp, "message": {"role": "assistant", "content": [{"type": "text", "text": answer}]}},
                     {"type": "ai-title", "aiTitle": title}]
        else:
            path = os.path.join(FAKE_HOME, ".codex", "sessions", time.strftime("%Y/%m/%d", time.gmtime(at)), "rollout-%s-%s.jsonl" % (stamp[:19].replace(":", "-"), sid))
            lines = [{"timestamp": stamp, "type": "session_meta", "payload": {"id": sid, "cwd": cwd}}] + [
                {"timestamp": stamp, "type": "response_item", "payload": {"type": "message", "role": role, "content": [{"type": kind, "text": text}]}}
                for role, kind, text in (("user", "input_text", title), ("user", "input_text", asked), ("assistant", "output_text", answer))]
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            f.writelines(json.dumps(one) + "\n" for one in lines)
        os.utime(path, (at, at))
    done = subprocess.run([PY, AGENT, "history", "--sync"], env=dict(os.environ, HOME=FAKE_HOME, CODEX_HOME=os.path.join(FAKE_HOME, ".codex")), capture_output=True, text=True)
    if done.returncode:
        sys.exit("The made-up history has no index: " + done.stderr)


def steers(state, seconds):
    """The orchestrator, for the first line of the list."""
    return [{"block_id": "orchestrator", "window_id": None, "status": {"records": [
        {"app": "claude-code", "state": state, "updated_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() - seconds))}]}}]


def marks():
    """One session for each mark, for the close-up of the list."""
    ago = lambda **more: dict({"rex": None, "agent": "claude"}, **more)
    reset = time.time() + 3 * 86400
    return {"session_id": None, "sessions": [
        ago(name="a", topic="Follow-up email to Halden Foods", state="needs you", kind="permission", age_seconds=70, project="sales"),
        ago(name="b", topic="Fix flaky checkout test", state="done", age_seconds=180, project="shop", ship={"branch": "fix/cart-fixture"}),
        ago(name="c", topic="Gift cards", state="done", age_seconds=540, project="shop", merged=True, agent="codex"),
        ago(name="d", topic="Screen 14 backend applicants", state="done", age_seconds=1080, project="hiring", agent="codex"),
        ago(name="e", topic="Move billing to the new API", state="working", age_seconds=2400, project="shop", goal="all tests pass"),
        ago(name="f", topic="Pitch deck from the Kelvane call", state="working", age_seconds=245, project="sales", model="claude-fable-5-2"),
        ago(name="g", topic="Import 12K old orders", state="idle", age_seconds=5400, project="shop", subtasks=["import"]),
        ago(name="h", topic="Redline the Brenmoor contract", state="idle", age_seconds=7200, project="legal"),
    ], "inputs": steers("working", 120), "limits": {"fetched_at": None, "windows": [{"name": "week", "percent": 78, "resets_at": reset}, {"name": "Fable", "percent": 92, "resets_at": reset}]},
        "codex_limits": {"fetched_at": None, "windows": [{"name": "week", "percent": 41, "resets_at": reset + 86400}]}}


def tab(session, label, command):
    """A new tab with one pane. Returns the tab and the pane."""
    before = {w["window_id"] for w in json.loads(rex("session", "inspect", session, "--json"))["windows"]}
    rex("window", "new", "-s", session, label, "--shell=none", "--focus=false", "--", *command)
    new = next(w for w in json.loads(rex("session", "inspect", session, "--json"))["windows"] if w["window_id"] not in before)
    return new["window_id"], new["layers"][0]["blocks"][0]["block_id"]


def split(session, anchor, direction, side, ratio, label, command):
    return call(session, "session.new_split", {"anchor_id": anchor, "direction": direction, "side": side, "ratio": ratio, "focus": False,
                "layout": {"block": {"flavor": SHELL, "label": label, "options": {"command": command}}}})["block_ids"][0]


def up():
    os.makedirs(STATE, exist_ok=True)
    closed()
    rows, session, anchors, places = [], None, [], {}
    for index, (name_of_tab, keys, ratios) in enumerate(TABS, 1):
        if session is None:
            made = json.loads(rex("new", LABEL, "--window", name_of_tab, "--shell=none", "--json", "--", *pane(keys[0])))
            session = made["session_id"]
            window, first = made["initial_windows"][0]["window_id"], made["initial_windows"][0]["block_ids"][0]
        else:
            window, first = tab(session, name_of_tab, pane(keys[0]))
        rex("block", "rename", "-s", session, first, SCENES[keys[0]]["title"])
        blocks = [first]
        for key, ratio in zip(keys[1:], ratios):
            blocks.append(split(session, blocks[-1], "horizontal", "after", ratio, SCENES[key]["title"], pane(key)))
        corners = ["left", "middle", "bottom right"] if len(keys) == 3 else ["left", "bottom right"]
        for key, block, corner in zip(keys, blocks, corners):
            name, state, kind, seconds = ROWS[key]
            rows.append({"name": name, "agent": SCENES[key].get("agent", "claude"), "topic": SCENES[key]["title"], "state": state, "kind": kind, "age_seconds": seconds,
                         "ship": {"branch": SHIP[key]} if key in SHIP else None,
                         "rex": {"session_id": session, "session_label": LABEL, "window_id": window, "tab": index,
                                 "tab_label": name_of_tab, "block_id": block, "pane_label": SCENES[key]["title"], "position": corner}})
            places[key] = [window, block]
        anchors.append(blocks[-1])
    reset = time.time() + 3 * 86400
    write(DATA, {"session_id": session, "sessions": rows, "inputs": steers("idle", 40), "limits": {"fetched_at": None, "windows": [
        {"name": "week", "percent": 42, "resets_at": reset}, {"name": "Fable", "percent": 31, "resets_at": reset}]},
        "codex_limits": {"fetched_at": None, "windows": [{"name": "week", "percent": 18, "resets_at": reset + 86400}]}})
    write(MARKS, marks())
    write(STAGE, {})
    lists = [split(session, anchor, "vertical", "before", 0.47, "rex-agent", lister(DATA)) for anchor in anchors]
    places["list"] = [places["flaky"][0], lists[0]]

    # The clip starts in a tab with an agent under the list. The click on the first line leads to a tab of the same shape, with the orchestrator there.
    for key, name_of_tab in (("pitch", "Pitch"), ("orchestrator", "Orchestrator")):
        window, left = tab(session, name_of_tab, pane("react"))
        right = split(session, left, "horizontal", "after", 0.4, SCENES["applicants"]["title"], pane("applicants"))
        top = split(session, right, "vertical", "before", 0.82, "rex-agent", lister(DATA))
        under = split(session, top, "vertical", "after", 0.5, SCENES[key]["title"], pane(key))
        places["before" if key == "pitch" else key], places["before-list" if key == "pitch" else key + "-list"] = [window, under], [window, top]
        lists.append(top)

    window, alone_in_tab = tab(session, "Pricing", pane("resumed"))
    rex("block", "rename", "-s", session, alone_in_tab, SCENES["resumed"]["title"])
    top = split(session, alone_in_tab, "vertical", "before", 0.43, "rex-agent", lister(DATA))
    places["resumed"], places["resumed-list"] = [window, alone_in_tab], [window, top]
    lists.append(top)

    # A phone has 48 columns, and Rex shows one pane at a time there. The list comes second, because an installed rex-agent closes a tab with only a list.
    window, chat = tab(session, "Phone", pane("phone"))
    rex("block", "rename", "-s", session, chat, SCENES["phone"]["title"])
    small = split(session, chat, "horizontal", "before", 0.29, "rex-agent", lister(DATA))
    close_up = split(session, chat, "horizontal", "after", 0.405, "rex-agent", lister(MARKS))
    for one in (small, chat, close_up):
        split(session, one, "vertical", "after", 0.72 if one != close_up else 0.45, SCENES["contract"]["title"], pane("contract"))
    places["phone-list"], places["phone"], places["marks"] = [window, small], [window, chat], [window, close_up]
    lists += [small, close_up]
    write(PLACES, {"session_id": session, "places": places})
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
    shutil.rmtree(FAKE_HOME, ignore_errors=True)


if __name__ == "__main__":
    {"up": up, "down": down}[sys.argv[1] if len(sys.argv) > 1 else "up"]()
