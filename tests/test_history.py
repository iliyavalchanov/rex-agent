import importlib.machinery
import importlib.util
import json
import os
import shutil
import sqlite3
import sys
import time
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fakes import AGENT, CODE, World, bare, in_terminal

ONE, TWO = "aaaa1111-0000", "bbbb2222-0000"


def line(role, text, day=1, **more):
    return json.dumps(dict({"type": role, "timestamp": "2026-10-%02dT10:00:00.000Z" % day, "message": {"role": role, "content": text}}, **more)) + "\n"


class History(World):
    def live(self, *parts):
        return os.path.join(self.home, ".claude", "projects", *parts)

    def kept(self, *parts):
        return os.path.join(self.home, "rex-agents", "projects.noindex", *parts)

    def write(self, path, text, mode="w"):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, mode) as f:
            f.write(text)

    def setUp(self):
        super().setUp()
        self.one, self.two = self.live("-p", ONE + ".jsonl"), self.live("-p", TWO + ".jsonl")
        self.write(self.one, line("user", "Fix the calendar sync", cwd=self.home)
                   + line("user", "<system-reminder>zebra</system-reminder>") + line("user", "<task-notification>zebra</task-notification>")
                   + line("user", [{"type": "tool_result", "content": "zebra"}]) + line("assistant", [{"type": "text", "text": "The timezone was wrong."}])
                   + json.dumps({"type": "ai-title", "aiTitle": "Calendar repair"}) + "\n")
        self.write(self.two, line("user", "Цена за Айнхел", 2, cwd=self.home) + line("assistant", "We agreed on 20K for the calendar.", 2))
        self.write(self.live("-p", ONE, "subagents", "a.jsonl"), "{}\n")

    def test_a_reminder_on_a_closed_session(self):
        self.run_agent("history")
        self.assertIn("Reminder set: Calendar repair", self.run_agent("remind", "2d", "check the sync", "--session", "aaaa1111"))
        path = self.cache("reminders.json")
        with open(path) as f:
            items = json.load(f)
        self.assertEqual([(x["session_id"], x["topic"], x["status"]) for x in items], [(ONE, "Calendar repair", "set")])
        items[0]["at"] = int(time.time()) - 60
        with open(path, "w") as f:
            json.dump(items, f)
        row = json.loads(self.run_agent("--json"))["sessions"][0]
        self.assertEqual((row["state"], row["closed"], row["topic"], row["reminder"]["note"]), ("reminder", True, "Calendar repair", "check the sync"))
        self.assertIn("Opened in a new tab", self.run_agent("history", "--resume", "aaaa1111"))
        self.assertEqual(bare(self.claudes()[0]["command"]), ["claude", "--resume", ONE])

    def test_copies_and_lists_newest_first(self):
        out = self.run_agent("history").splitlines()
        self.assertIn("Цена за Айнхел", out[0])
        self.assertIn("Calendar repair", out[1])
        self.assertTrue(os.path.isfile(self.kept("-p", ONE, "subagents", "a.jsonl")))
        self.assertEqual(os.stat(os.path.join(self.home, "rex-agents")).st_mode & 0o777, 0o700)
        with open(os.path.join(self.home, "rex-agents", "INDEX.md"), encoding="utf-8") as f:
            self.assertIn("(projects.noindex/-p/%s.jsonl)" % ONE, f.read())

    def home_session(self):
        tool = os.path.join(self.home, "tools", "claude")
        self.write(tool, '#!/bin/sh\npwd > "$HOME/opened"\nprintf "%s\\n" "$@" >> "$HOME/opened"\ncat "$2" > "$HOME/brief"\n')
        code, out = in_terminal([sys.executable, AGENT, "home"], env=self.env, cwd=self.home)
        self.assertEqual(code, 0, out)
        with open(os.path.join(self.home, "opened")) as f:
            opened = f.read().splitlines()
        with open(os.path.join(self.home, "brief"), encoding="utf-8") as f:
            return opened, f.read()

    def test_home_knows_every_session(self):
        self.world(2)
        opened, brief = self.home_session()
        self.assertEqual(opened[:2], [os.path.join(self.home, "rex-agents"), "--append-system-prompt-file"])
        self.assertEqual(len(opened), 3)
        self.assertIn("2 of 25", brief)
        self.assertIn("topic 2.", brief)
        self.assertIn("the newest 2 of 2", brief)
        self.assertIn("| aaaa1111 | ~ | Calendar repair", brief)
        self.assertIn("| bbbb2222 | ~ | Цена за Айнхел", brief)
        self.assertIn("The user typed `rex`", brief)
        self.assertEqual(len(self.claudes()), 2)

    def test_home_in_codex(self):
        folder = os.path.join(self.home, ".codex")
        os.makedirs(folder)
        db = sqlite3.connect(os.path.join(folder, "state_5.sqlite"))
        db.execute("CREATE TABLE threads(id, cwd, name, title, updated_at, archived, rollout_path)")
        db.execute("INSERT INTO threads VALUES('cccc3333-0000', ?, NULL, 'Cart\ntotals', 1790000000, 0, '')", (self.home,))
        db.commit()
        db.close()
        _, brief = self.home_session()
        self.assertIn("| cccc3333-0000 | ~ | Cart totals | codex", brief)
        self.write(os.path.join(self.home, "tools", "codex"), '#!/bin/sh\npwd > "$HOME/opened"\nprintf "%s\\n" "$@" >> "$HOME/opened"\n')

        def opened(*args):
            code, out = in_terminal([sys.executable, AGENT, "home", *args], env=self.env, cwd=self.home)
            self.assertEqual(code, 0, out)
            with open(os.path.join(self.home, "opened")) as f:
                return f.read().splitlines()

        here = os.path.join(self.home, "rex-agents")
        self.assertEqual(opened("--agent", "codex"), [here, "-c", "project_doc_max_bytes=1000000", "-c", 'projects={"%s"={trust_level="trusted"}}' % here])
        told = os.path.join(here, "AGENTS.override.md")
        self.assertEqual(os.stat(told).st_mode & 0o777, 0o600)
        with open(told, encoding="utf-8") as f:
            self.assertIn("| aaaa1111 | ~ | Calendar repair", f.read())
        os.remove(os.path.join(self.home, "tools", "claude"))
        self.assertEqual(opened()[1], "-c")
        os.mkdir(os.path.join(here, ".codex"))
        self.assertNotIn("trust_level", " ".join(opened()))

    def test_home_is_trusted_in_claude_code(self):
        state, here = os.path.join(self.home, ".claude.json"), os.path.join(self.home, "rex-agents")

        def after(text):
            self.write(state, text)
            os.chmod(state, 0o600)
            self.home_session()
            self.assertFalse(os.path.exists(state + ".lock"))
            self.assertEqual([n for n in os.listdir(self.home) if n.startswith(".claude.json.")], [])
            with open(state, encoding="utf-8") as f:
                return f.read()

        before = {"name": "Илия", "projects": {"/a": {"hasTrustDialogAccepted": False}, here: {"hasTrustDialogAccepted": False, "cost": 2}}}
        now = json.loads(after(json.dumps(before)))
        self.assertIs(now["projects"][here].pop("hasTrustDialogAccepted"), True)
        before["projects"][here].pop("hasTrustDialogAccepted")
        self.assertEqual(now, before)
        self.assertEqual(os.stat(state).st_mode & 0o777, 0o600)
        self.assertIs(json.loads(after("{}"))["projects"][here]["hasTrustDialogAccepted"], True)
        self.assertEqual(after("{ broken"), "{ broken")
        os.mkdir(os.path.join(here, ".claude"))
        self.assertEqual(after("{}"), "{}")

    def test_home_waits_for_the_lock_of_claude_code(self):
        state = os.path.join(self.home, ".claude.json")
        self.write(state, "{}")
        os.mkdir(state + ".lock")
        self.home_session()
        with open(state) as f:
            self.assertEqual(f.read(), "{}")
        self.assertTrue(os.path.isdir(state + ".lock"))

    def test_home_works_without_history(self):
        self.run_agent("history", "--off")
        _, brief = self.home_session()
        self.assertNotIn("Index of the saved conversations", brief)

    def test_home_needs_a_terminal(self):
        self.assertIn("needs a terminal", self.run_agent("home", code=2))

    def test_search(self):
        self.assertIn("bbbb2222", self.run_agent("history", "айнхел"))
        self.assertIn("aaaa1111", self.run_agent("history", "calendar timez"))
        self.assertNotIn("bbbb2222", self.run_agent("history", "calendar timez"))
        self.assertIn("No saved conversation", self.run_agent("history", "zebra"))
        some = self.run_agent("history", "--search", '20K "OR (* unknownword')
        self.assertIn("bbbb2222", some)
        self.assertIn("hold some of them", some)
        self.assertIn("No saved conversation", self.run_agent("history", "--search", "***"))

    def test_a_deleted_session_stays(self):
        self.run_agent("history", "--sync")
        shutil.rmtree(self.live("-p"))
        self.assertIn("The timezone was wrong.", self.run_agent("history", "--show", "aaaa"))

    def test_reads_new_lines_once_and_a_changed_file_again(self):
        self.run_agent("history", "--sync")
        new = line("user", "Now the reminders", 3)
        self.write(self.one, new[:30], "a")
        self.assertIn("2 messages", self.run_agent("history", "--show", "aaaa"))
        self.write(self.one, new[30:], "a")
        self.assertIn("3 messages", self.run_agent("history", "--show", "aaaa"))
        self.write(self.one, line("user", "Something else " * 200, 4, cwd=self.home))
        self.assertIn("1 messages", self.run_agent("history", "--show", "aaaa"))
        self.assertNotIn("aaaa1111", self.run_agent("history", "timezone"))

    def test_an_emptied_file_does_not_replace_the_copy(self):
        self.run_agent("history", "--sync")
        self.write(self.one, "")
        self.assertIn("The timezone was wrong.", self.run_agent("history", "--show", "aaaa"))

    def test_a_broken_index_is_built_again(self):
        self.run_agent("history", "--sync")
        self.write(os.path.join(self.home, "rex-agents", "index.db"), "not a database " * 100)
        self.assertIn("aaaa1111", self.run_agent("history", "timezone"))

    def test_show_only_the_messages_with_the_words(self):
        out = self.run_agent("history", "--show", "aaaa", "timezone")
        self.assertIn("The timezone was wrong.", out)
        self.assertNotIn("Fix the calendar", out)
        self.assertIn("No saved conversation", self.run_agent("history", "--show", "cccc", code=2))

    def test_resume_puts_a_deleted_session_back(self):
        self.run_agent("history", "--sync")
        shutil.rmtree(self.live("-p"))
        self.run_agent("history", "--resume", "aaaa", "go on")
        pane, = self.claudes()
        self.assertEqual(bare(pane["command"]), ["claude", "--resume", ONE, "--", "go on"])
        self.assertEqual(pane["dir"], self.home)
        self.assertLess(time.time() - os.path.getmtime(self.one), 60)
        self.assertTrue(os.path.isfile(self.live("-p", ONE, "subagents", "a.jsonl")))

    def test_resume_in_another_folder_when_the_old_one_is_gone(self):
        self.write(self.one, line("user", "x", cwd="/gone"))
        self.assertIn("--dir", self.run_agent("history", "--resume", "aaaa", code=2))
        self.run_agent("history", "--resume", "aaaa", "--dir", self.home)
        self.assertEqual(self.claudes()[0]["dir"], self.home)
        self.assertTrue(os.path.isfile(self.live("".join(c if c.isalnum() else "-" for c in self.home), ONE + ".jsonl")))

    def test_a_copy_leaves_the_session_alone(self):
        self.run_agent("history", "--sync")
        shutil.rmtree(self.live("-p"))
        self.assertIn("Opened a copy", self.run_agent("history", "--resume", "aaaa", "--fork", "go on"))
        pane, = self.claudes()
        self.assertEqual(bare(pane["command"]), ["claude", "--resume", ONE, "--fork-session", "--", "go on"])
        self.assertTrue(os.path.isfile(self.one))
        self.assertIn("--fork needs", self.run_agent("history", "--fork", code=2))

    def test_the_first_copy_says_what_is_there(self):
        self.write(self.live("-p", "script.jsonl"), line("user", "Nightly report", 3, cwd=self.home, entrypoint="sdk-cli"))
        self.write(self.live("-p", "broken.jsonl"), line("user", "[Request interrupted by user]", 3, cwd=self.home))
        out = self.run_agent("history", "--sync")
        self.assertIn("2 earlier conversations are ready to continue, back to 1 Oct 2026. Press l in the list", out)
        self.assertIn("Nightly report", self.run_agent("history"))
        _, brief = self.home_session()
        self.assertNotIn("Nightly report", brief)

    def test_an_index_of_an_older_version_is_built_again(self):
        self.run_agent("history", "--sync")
        db = sqlite3.connect(os.path.join(self.home, "rex-agents", "index.db"))
        db.executescript("ALTER TABLE session DROP COLUMN script; PRAGMA user_version = 1;" if sqlite3.sqlite_version_info >= (3, 35)
                         else "PRAGMA user_version = 1;")
        db.close()
        self.assertIn("2 earlier conversations", self.run_agent("history", "--sync"))

    def test_resume_waits_in_the_queue(self):
        self.world(25)
        self.assertIn("waits in the queue", self.run_agent("history", "--resume", "aaaa"))
        self.assertIn("Calendar repair", self.run_agent("queue"))

    def test_import_adds_but_never_replaces_newer(self):
        self.run_agent("history", "--sync")
        old = os.path.join(self.home, "backup", "projects", "-p")
        self.write(os.path.join(old, "cccc3333.jsonl"), line("user", "An older one"))
        self.write(os.path.join(old, ONE + ".jsonl"), line("user", "stale"))
        os.utime(os.path.join(old, ONE + ".jsonl"), (1, 1))
        self.assertIn("holds 3 conversations", self.run_agent("history", "--import", os.path.join(self.home, "backup")))
        self.assertIn("The timezone was wrong.", self.run_agent("history", "--show", "aaaa"))
        self.assertIn("holds no Claude", self.run_agent("history", "--import", os.path.join(self.home, "tools"), code=2))
        self.assertTrue(os.path.isfile(os.path.join(old, "cccc3333.jsonl")))

    def test_off_stops_the_copying_and_keeps_the_search(self):
        self.run_agent("history", "--off")
        self.assertIn("is off", self.run_agent("history", code=1))
        self.assertFalse(os.path.exists(os.path.join(self.home, "rex-agents")))
        self.assertIn("holds 2 conversations", self.run_agent("history", "--on"))
        self.run_agent("history", "--off")
        self.write(self.one, line("user", "later words", 5), "a")
        self.assertIn("No saved conversation", self.run_agent("history", "later"))
        self.assertIn("aaaa1111", self.run_agent("history", "timezone"))


CART, PART = "01a26c9b-3c4c-7131-842c-5b226700c2c9", "01a26c9b-5d5c-7192-8531-f56b9acc7ab6"


class CodexHistory(World):
    write = History.write

    def setUp(self):
        super().setUp()
        for name in ("a", "b"):
            self.write(os.path.join(self.home, ".claude", "projects", "-p", name + ".jsonl"), line("user", "Claude " + name, cwd=self.home))

    def rollout(self, sid, *turns, **meta):
        path = os.path.join(self.home, ".codex", "sessions", "2026", "12", "13", "rollout-2026-12-13T01-34-02-%s.jsonl" % sid)
        rows = [{"type": "session_meta", "payload": dict({"id": sid, "cwd": self.home}, **meta)}]
        rows += [{"type": "response_item", "payload": {"type": "message", "role": role, "content": [{"type": "input_text", "text": text}]}}
                 for role, text in turns]
        self.write(path, "".join(json.dumps(dict(r, timestamp="2026-09-01T10:00:00.000Z")) + "\n" for r in rows))
        return path

    def codex(self):
        self.rollout(PART, ("user", "quokka"), source={"subagent": "review"})
        return self.rollout(CART, ("developer", "quokka"), ("user", "# AGENTS.md instructions\nquokka"), ("user", "<environment_context>quokka"),
                            ("user", "Fix the cart"), ("assistant", "The total was rounded twice."))

    def test_codex_sessions_are_searched_and_read(self):
        self.codex()
        self.assertIn("holds 3 conversations", self.run_agent("history", "--on"))
        out = self.run_agent("history", "rounded")
        self.assertIn("01a26c9b-3c4c  %s  Fix the cart  codex" % self.home, out.replace("~", self.home))
        self.assertIn("No saved conversation", self.run_agent("history", "quokka"))
        self.assertIn("CODEX 2026", self.run_agent("history", "--show", "01a26c9b-3c4c"))
        with open(os.path.join(self.home, "rex-agents", "INDEX.md"), encoding="utf-8") as f:
            self.assertIn("(codex.noindex/sessions/2026/12/13/rollout-", f.read())

    def test_a_deleted_codex_session_comes_back(self):
        path = self.codex()
        self.run_agent("history", "--sync")
        shutil.rmtree(os.path.join(self.home, ".codex"))
        self.run_agent("history", "--resume", "01a26c9b-3c4c", "go on")
        pane, = self.claudes()
        self.assertEqual(bare(pane["command"]), ["codex", "resume", CART, "--", "go on"])
        self.assertTrue(os.path.isfile(path))

    def test_a_copy_of_a_codex_session(self):
        self.codex()
        self.run_agent("history", "--resume", "01a26c9b-3c4c", "--fork")
        self.assertEqual(bare(self.claudes()[0]["command"]), ["codex", "fork", CART])

    def test_a_run_of_a_script_is_no_session_to_continue(self):
        self.rollout(CART, ("user", "Nightly check"), source="exec")
        self.assertIn("2 earlier conversations", self.run_agent("history", "--sync"))

    def test_codex_sessions_of_an_older_copy(self):
        self.codex()
        os.rename(os.path.join(self.home, ".codex"), os.path.join(self.home, "backup"))
        self.assertIn("holds 1 conversations", self.run_agent("history", "--import", os.path.join(self.home, "backup")))


class Moved(World):
    """Version 1.37.0 gave the folder ~/rex-sessions the name ~/rex-agents."""
    write, rollout = History.write, CodexHistory.rollout

    def setUp(self):
        super().setUp()
        self.old, self.new = (os.path.join(self.home, name) for name in ("rex-sessions", "rex-agents"))
        self.write(os.path.join(self.old, "AGENTS.override.md"), "kept")

    def claude(self, folder, *parts):
        return os.path.join(self.home, ".claude", "projects", "".join(c if c.isalnum() else "-" for c in folder), *parts)

    def test_the_first_command_moves_the_folder_with_what_claude_code_keeps_for_it(self):
        state = os.path.join(self.home, ".claude.json")
        self.write(self.claude(self.old, "memory", "MEMORY.md"), "a note")
        self.write(self.claude(self.old, ONE + ".jsonl"), line("user", "Fix the calendar sync", cwd=self.old))
        self.write(state, json.dumps({"projects": {self.old: {"hasTrustDialogAccepted": True, "allowedTools": ["Bash(ls)"]}}}))
        # Claude Code and Codex run in the folder, and one agent runs in another folder.
        self.world(3)
        world = self.get()
        world["panes"][1]["dir"] = world["panes"][2]["dir"] = self.old
        world["panes"][2]["runs"] = "codex"
        self.put(world)
        for _ in range(2):
            self.assertEqual(len(json.loads(self.run_agent("--json"))["sessions"]), 3)
            with open(os.path.join(self.new, "AGENTS.override.md")) as f:
                self.assertEqual(f.read(), "kept")
            # The two agents know the folder by its old name, so a link stays for them.
            self.assertEqual(os.readlink(self.old), self.new)
            with open(self.cache("moved.json")) as f:
                self.assertEqual(json.load(f), {"pids": [900001, 900002], "blocks": [], "claude": True})
        # Claude Code finds the conversations and the memory of the folder under both names. So an agent that
        # runs writes on, and after a restart it comes back with its conversation.
        self.assertEqual((os.path.islink(self.claude(self.new)), os.readlink(self.claude(self.old))), (False, self.claude(self.new)))
        for folder in (self.old, self.new):
            with open(self.claude(folder, "memory", "MEMORY.md")) as f:
                self.assertEqual(f.read(), "a note")
            self.assertTrue(os.path.isfile(self.claude(folder, ONE + ".jsonl")))
        with open(state) as f:
            projects = json.load(f)["projects"]
        self.assertEqual(projects[self.new], {"hasTrustDialogAccepted": True, "allowedTools": ["Bash(ls)"]})
        self.assertEqual(projects[self.old], projects[self.new])

    def test_the_orchestrator_and_the_waiting_agent_run_in_the_folder_too(self):
        """They are no lines of the list, so the move notes their panes. The agent that waits has no conversation, and it closes."""
        for agent in ("claude", "codex"):
            for path in (self.old, self.cache("moved.json")):
                if os.path.islink(path) or os.path.isfile(path):
                    os.remove(path)
            if os.path.isdir(self.new):
                os.rename(self.new, self.old)
            self.world(1)
            world = self.get()
            world["sessions"] = [{"id": "s1", "label": "general"}, {"id": "s2", "label": "orchestrator"}]
            world["panes"] += [{"block": "b5", "window": "w5", "label": "Orchestrator", "pid": 900005, "runs": agent, "dir": self.old, "title": "", "state": "idle", "session": "s2"},
                               {"block": "b6", "window": None, "label": "rex-agent spare %s %d" % (agent, time.time()), "pid": 900006, "runs": agent,
                                "dir": self.old, "title": "", "state": "idle", "command": [agent]}]
            self.put(world)
            self.assertEqual(len(json.loads(self.run_agent("--json"))["sessions"]), 1)
            with open(self.cache("moved.json")) as f:
                self.assertEqual(json.load(f), {"pids": [], "blocks": ["b5", "b6"], "claude": True}, agent)
            self.assertEqual((os.readlink(self.old), [p["block"] for p in self.get()["panes"]]), (self.new, ["b0", "b1", "b5"]), agent)

    def test_the_link_stays_while_the_orchestrator_from_before_the_move_is_open(self):
        os.rename(self.old, self.new)
        with mock.patch.dict(os.environ, self.env):
            agent = importlib.util.module_from_spec(importlib.util.spec_from_loader("ra", importlib.machinery.SourceFileLoader("ra", CODE)))
            agent.__loader__.exec_module(agent)
        pane = lambda block: {"block_id": block, "session_id": "s1", "window_id": "w5"}
        # The orchestrator is no line of the list. The agent that waited is a pane in a tab, when the New agent button showed it meanwhile.
        for noted, inputs, panes, stays in ((["b5", "b6"], [pane("b5")], [], True), (["b5", "b6"], [], [pane("b6")], True), (["b5", "b6"], [pane("b7")], [pane("b8")], False),
                                            # Nobody could note them. Then the link stays while an orchestrator is open.
                                            (None, [pane("b7")], [], True), (None, [], [], False)):
            if not os.path.lexists(self.old):
                os.symlink(self.new, self.old)
            with open(self.cache("moved.json"), "w") as f:
                json.dump({"pids": [], "blocks": noted} if noted else {}, f)
            agent.LAST.update(inputs=inputs, panes=panes)
            agent.forget_old_history([])
            self.assertEqual(os.path.islink(self.old), stays, (noted, inputs, panes))

    def test_the_second_part_of_the_move_is_tried_again(self):
        """The command that moved the folder ended before it, or Claude Code held its file."""
        state = os.path.join(self.home, ".claude.json")
        self.write(self.claude(self.old, "memory", "MEMORY.md"), "a note")
        self.write(state, json.dumps({"projects": {self.old: {"hasTrustDialogAccepted": True}}}))
        os.rename(self.old, self.new)
        os.symlink(self.new, self.old)
        self.write(self.cache("moved.json"), json.dumps({"pids": [], "blocks": []}))
        os.mkdir(state + ".lock")
        self.run_agent("--json")
        with open(self.claude(self.new, "memory", "MEMORY.md")) as f:
            self.assertEqual((f.read(), os.readlink(self.claude(self.old))), ("a note", self.claude(self.new)))
        with open(state) as f, open(self.cache("moved.json")) as g:
            self.assertEqual((list(json.load(f)["projects"]), json.load(g)), ([self.old], {"pids": [], "blocks": []}))
        # The links stay until this part is done, also when no agent from before the move is open.
        with mock.patch.dict(os.environ, self.env):
            agent = importlib.util.module_from_spec(importlib.util.spec_from_loader("ra", importlib.machinery.SourceFileLoader("ra", CODE)))
            agent.__loader__.exec_module(agent)
        agent.forget_old_history([])
        self.assertTrue(os.path.islink(self.old))
        os.rmdir(state + ".lock")
        self.run_agent("--json")
        with open(state) as f, open(self.cache("moved.json")) as g:
            self.assertEqual((sorted(json.load(f)["projects"]), json.load(g)), (sorted([self.old, self.new]), {"pids": [], "blocks": [], "claude": True}))
        agent.forget_old_history([])
        self.assertEqual([os.path.lexists(path) for path in (self.old, self.claude(self.old), self.cache("moved.json"))], [False] * 3)
        self.assertTrue(os.path.isfile(self.claude(self.new, "memory", "MEMORY.md")))

    def test_a_link_of_the_user_stays_and_the_new_name_leads_to_the_same_folder(self):
        disk = os.path.join(self.home, "disk", "history")
        os.makedirs(os.path.dirname(disk))
        os.rename(self.old, disk)
        os.symlink(disk, self.old)
        self.write(self.claude(disk, ONE + ".jsonl"), line("user", "Fix the calendar sync", cwd=disk))
        self.run_agent("history", "--sync")
        self.assertEqual((os.readlink(self.new), os.readlink(self.old), os.path.exists(self.cache("moved.json"))), (disk, disk, False))
        self.assertIn("Fix the calendar sync", self.run_agent("history", "calendar"))
        self.assertEqual(sorted(os.listdir(os.path.dirname(disk))), ["history"])
        # The link is not one that rex-agent made, so it is never removed.
        with mock.patch.dict(os.environ, self.env):
            agent = importlib.util.module_from_spec(importlib.util.spec_from_loader("ra", importlib.machinery.SourceFileLoader("ra", CODE)))
            agent.__loader__.exec_module(agent)
        agent.forget_old_history([])
        self.assertEqual((os.readlink(self.new), os.readlink(self.old)), (disk, disk))

    def test_nothing_moves_when_the_new_folder_is_there(self):
        self.write(os.path.join(self.new, "INDEX.md"), "new")
        self.run_agent("--json")
        self.assertEqual((os.path.islink(self.old), os.listdir(self.old), os.listdir(self.new)), (False, ["AGENTS.override.md"], ["INDEX.md"]))
        self.assertFalse(os.path.exists(self.cache("moved.json")))

    def test_a_conversation_from_the_old_folder_opens_in_the_new_one(self):
        self.write(self.claude(self.old, ONE + ".jsonl"), line("user", "Fix the calendar sync", cwd=self.old))
        self.rollout(CART, ("user", "Fix the cart"), ("assistant", "The total was rounded twice."), cwd=self.old)
        self.run_agent("history", "--sync")
        self.assertTrue(os.path.islink(self.old))
        # With the link and without it, the conversation opens in the folder with the new name.
        for link in (True, False):
            if not link:
                os.remove(self.old)
                os.remove(self.claude(self.old))
            for short, command in (("aaaa1111", ["claude", "--resume", ONE]), ("01a26c9b-3c4c", ["codex", "resume", CART])):
                self.world(0)
                self.assertIn("Opened in a new tab", self.run_agent("history", "--resume", short))
                self.assertEqual([(bare(p["command"]), p["dir"]) for p in self.claudes()], [(command, self.new)], (link, short))
            # Claude Code deleted the conversation, and it is back.
            self.assertTrue(os.path.isfile(self.claude(self.new, ONE + ".jsonl")))
            os.remove(self.claude(self.new, ONE + ".jsonl"))

    def test_the_link_stays_while_an_agent_from_before_the_move_is_open(self):
        os.rename(self.old, self.new)
        os.makedirs(self.claude(self.new))
        with mock.patch.dict(os.environ, self.env):
            agent = importlib.util.module_from_spec(importlib.util.spec_from_loader("ra", importlib.machinery.SourceFileLoader("ra", CODE)))
            agent.__loader__.exec_module(agent)
        row = lambda pid, kind, cwd: {"pid": pid, "agent": kind, "cwd": cwd}
        # The agents were noted at the move: Claude Code and Codex alike, by their process.
        for pids, rows, stays in (([7, 8], [row(8, "codex", self.new)], True), ([7, 8], [row(9, "claude", self.old)], False), ([], [], False),
                                  # Nobody could note them. Claude Code still names the old folder. Rex gives the folder of Codex by its new name.
                                  (None, [row(9, "claude", self.old)], True), (None, [row(9, "codex", self.new)], True),
                                  (None, [row(9, "claude", self.new), row(10, "codex", self.home)], False)):
            for link, folder in ((self.old, self.new), (self.claude(self.old), self.claude(self.new))):
                if not os.path.lexists(link):
                    os.symlink(folder, link)
            with open(self.cache("moved.json"), "w") as f:
                json.dump({"pids": pids}, f)
            agent.forget_old_history(rows)
            self.assertEqual([os.path.islink(self.old), os.path.islink(self.claude(self.old)), os.path.exists(self.cache("moved.json"))], [stays] * 3, (pids, rows))
        self.assertEqual(os.listdir(self.new), ["AGENTS.override.md"])
        # A Codex agent from before the move is still found by the old name of its folder.
        self.assertEqual(agent.old_names(self.new), [self.new, self.old])
        # A folder of the user with that name is never removed.
        os.mkdir(self.old)
        agent.forget_old_history([])
        self.assertTrue(os.path.isdir(self.old))


if __name__ == "__main__":
    unittest.main()
