import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fakes import in_terminal

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD = "rex-claude-sessions"
LINE = 'pcall(dofile, os.getenv("HOME") .. "/.local/share/rex-agent/rex/rex-agent.lua") -- rex-agent'
OLD_LINE = 'pcall(dofile, os.getenv("HOME") .. "/.local/share/%s/rex/claude-sessions.lua") -- %s' % (OLD, OLD)
OLD_HOOK = '"$HOME/.local/bin/sessions" hook 2>/dev/null || true # %s' % OLD
OTHER_HOOK = "echo other"
VIEW = {"session_id": "s1", "active_window_id": "w1", "windows": [{"window_id": "w1", "label": "Window 1", "layers": [
    {"kind": "tiled", "layout": {"block_id": "b1"},
     "blocks": [{"block_id": "b1", "label": "Sessions", "creator_name": "com.superlogical.terminal"}]}]}]}
FAKE_REX = """#!/bin/sh
echo "$*" >> "$CALLS"
case "$1 $2" in
  "ls --json") echo '{"sessions":[{"session_id":"s1"}]}' ;;
  "session inspect") echo '%s' ;;
  *) echo '{}' ;;
esac
""" % json.dumps(VIEW)


class Install(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = os.path.realpath(tmp.name)
        tools = self.path("tools")
        os.makedirs(tools)
        self.write("tools/rex", FAKE_REX, 0o755)
        os.makedirs(self.path(".claude"))
        self.env = {"HOME": self.home, "PATH": "/usr/bin:/bin:/usr/sbin:/sbin", "REX_BIN_DIR": tools,
                    "CALLS": self.path("calls")}

    def path(self, *parts):
        return os.path.join(self.home, *parts)

    def write(self, name, text, mode=0o644):
        os.makedirs(os.path.dirname(self.path(name)), exist_ok=True)
        with open(self.path(name), "w") as f:
            f.write(text)
        os.chmod(self.path(name), mode)

    def read(self, name):
        with open(self.path(name)) as f:
            return f.read()

    def script(self, name):
        done = subprocess.run(["/bin/sh", os.path.join(ROOT, name)], env=self.env, capture_output=True, text=True, timeout=120)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        return done.stdout

    def hooks(self):
        groups = (json.loads(self.read(".claude/settings.json")).get("hooks") or {}).get("PostToolUse") or []
        return [h["command"] for group in groups for h in group["hooks"]]

    def old_install(self):
        self.write(".local/share/%s/bin/sessions" % OLD, "old\n")
        self.write(".local/bin/sessions", '#!/bin/sh\n# %s\nexec false\n' % OLD, 0o755)
        self.write(".cache/%s/project-view" % OLD, "all")
        self.write(".config/%s/alert" % OLD, "#!/bin/sh\n", 0o755)
        self.write(".claude/skills/%s/SKILL.md" % OLD, "old\n")
        self.write(".config/rex/init.lua", 'CLAUDE_SESSIONS_KEY = "cmd+shift+j"\n\n%s\n' % OLD_LINE)
        self.write(".claude/settings.json", json.dumps({"model": "x", "hooks": {"PostToolUse": [
            {"matcher": "Bash", "hooks": [{"type": "command", "command": OTHER_HOOK}]},
            {"matcher": "Bash", "hooks": [{"type": "command", "command": OLD_HOOK}]}]}}, indent=2))

    def test_new_install(self):
        out = self.script("install.sh")
        self.assertIn("rex-agent is installed.", out)
        self.assertNotIn(OLD, out)
        for command in ("rex-agent", "sessions"):
            version = subprocess.run([self.path(".local/bin", command), "--version"], env=self.env, capture_output=True, text=True)
            self.assertTrue(version.stdout.startswith("rex-agent "), version.stdout + version.stderr)
        self.assertEqual(self.read(".config/rex/init.lua").count(LINE), 1)
        self.assertTrue(os.path.isfile(self.path(".claude/skills/rex-agent/SKILL.md")))
        for part in (".claude-plugin/plugin.json", "hooks/hooks.json", "hooks/register.tsx", "types/index.d.ts"):
            self.assertTrue(os.path.isfile(self.path(".claude/skills/rex-agent", part)), part)
        self.assertTrue(os.path.isfile(self.path(".local/share/rex-agent/sounds/jobs-done.mp3")))
        self.assertTrue(os.path.isdir(self.path(".cache/rex-agent")))
        self.assertEqual(self.hooks(), ['"$HOME/.local/bin/rex-agent" hook 2>/dev/null || true # rex-agent'])

    def test_codex_gets_the_skill_and_the_hooks(self):
        os.makedirs(self.path(".codex"))
        self.assertIn("asks you once to trust them", self.script("install.sh"))
        self.assertTrue(os.path.isfile(self.path(".agents/skills/rex-agent/SKILL.md")))
        self.assertEqual(set(json.loads(self.read(".codex/hooks.json"))["hooks"]), {"PostToolUse", "SessionStart", "UserPromptSubmit"})
        self.script("uninstall.sh")
        self.assertFalse(os.path.exists(self.path(".agents/skills/rex-agent")))
        self.assertEqual(json.loads(self.read(".codex/hooks.json")), {})

    def test_nothing_for_codex_without_codex(self):
        self.script("install.sh")
        self.assertFalse(os.path.exists(self.path(".agents")))
        self.assertFalse(os.path.exists(self.path(".codex")))

    def test_no_list_above_the_prompt_stays_off(self):
        self.env["REX_AGENT_ROW"] = "0"
        self.script("install.sh")
        del self.env["REX_AGENT_ROW"]
        self.script("install.sh")
        self.assertTrue(os.path.exists(self.path(".cache/rex-agent/row-off")))
        self.assertFalse(os.path.exists(self.path(".claude/skills/rex-agent/hooks")))

    def test_no_sound_when_the_user_says_so(self):
        self.env["REX_AGENT_SOUND"] = "0"
        self.script("install.sh")
        del self.env["REX_AGENT_SOUND"]
        self.script("install.sh")
        self.assertTrue(os.path.exists(self.path(".cache/rex-agent/sound-off")))

    def test_no_sort_and_no_sleep_stay_off_until_the_user_turns_them_on(self):
        for value, off in (("0", True), (None, True), ("1", False)):
            for name in ("REX_AGENT_SORT", "REX_AGENT_SLEEP"):
                self.env.pop(name, None)
                if value:
                    self.env[name] = value
            self.script("install.sh")
            self.assertEqual([os.path.exists(self.path(".cache/rex-agent/%s-off" % name)) for name in ("sort", "sleep")], [off, off])

    def test_the_sorting_is_off_before_an_open_list_can_start_on_the_new_files(self):
        self.env["REX_AGENT_SORT"] = "0"
        # The tools of the installer come first in its path, so this one sees when the new files arrive.
        self.write("tools/mv", '#!/bin/sh\ncase "$*" in *bin.new*) ls "$HOME/.cache/rex-agent" > "$HOME/then" ;; esac\nexec /bin/mv "$@"\n', 0o755)
        self.env["PATH"] = self.path("tools") + ":" + self.env["PATH"]
        self.script("install.sh")
        self.assertIn("sort-off", self.read("then"))

    def test_second_run_adds_nothing(self):
        self.script("install.sh")
        self.script("install.sh")
        self.assertEqual(self.read(".config/rex/init.lua").count("rex-agent.lua"), 1)
        self.assertEqual(len(self.hooks()), 1)

    def test_moves_an_old_install(self):
        self.old_install()
        out = self.script("install.sh")
        self.assertIn("It replaces %s on this Mac." % OLD, out)
        for gone in (".local/share/" + OLD, ".cache/" + OLD, ".config/" + OLD, ".claude/skills/" + OLD):
            self.assertFalse(os.path.exists(self.path(gone)), gone)
        self.assertEqual(self.read(".cache/rex-agent/project-view"), "all")
        self.assertTrue(os.access(self.path(".config/rex-agent/alert"), os.X_OK))
        config = self.read(".config/rex/init.lua")
        self.assertNotIn(OLD, config)
        self.assertEqual(config.count(LINE), 1)
        self.assertIn('CLAUDE_SESSIONS_KEY = "cmd+shift+j"', config)
        self.assertIn(OLD_LINE, self.read(".config/rex/init.lua.before-rex-agent"))
        self.assertEqual(self.hooks(), [OTHER_HOOK, '"$HOME/.local/bin/rex-agent" hook 2>/dev/null || true # rex-agent'])
        self.assertEqual(json.loads(self.read(".claude/settings.json"))["model"], "x")
        self.assertIn("share/rex-agent/bin/rex-agent", self.read(".local/bin/sessions"))
        self.assertIn("block close -s s1 b1", self.read("calls"))

    def test_keeps_old_settings_beside_new_ones(self):
        self.old_install()
        self.write(".cache/rex-agent/limits-off", "")
        self.script("install.sh")
        self.assertEqual(self.read(".cache/rex-agent/project-view"), "all")
        self.assertTrue(os.path.exists(self.path(".cache/rex-agent/limits-off")))
        self.assertFalse(os.path.exists(self.path(".cache/" + OLD)))

    def test_new_install_leaves_the_lists_open(self):
        self.script("install.sh")
        self.assertNotIn("block close", self.read("calls"))

    def test_leaves_a_sessions_command_of_the_user(self):
        self.write(".local/bin/sessions", "#!/bin/sh\necho mine\n", 0o755)
        out = self.script("install.sh")
        self.assertIn("Left %s alone" % self.path(".local/bin/sessions"), out)
        self.assertEqual(self.read(".local/bin/sessions"), "#!/bin/sh\necho mine\n")
        self.assertTrue(os.access(self.path(".local/bin/rex-agent"), os.X_OK))

    def wrapper(self, *args, **env):
        return subprocess.run([self.path(".local/bin/rex"), *args], env=dict(self.env, **env), capture_output=True, text=True, timeout=30)

    def test_rex_ui_and_pass_through(self):
        self.script("install.sh")
        self.write("tools/rex", '#!/bin/sh\nfor a in "$@"; do echo "[$a]"; done\nexit 7\n', 0o755)
        self.assertIn("`rex-agent ui` needs a terminal.", self.wrapper("ui").stderr)
        done = self.wrapper("send", "two words", "", "a:b *")
        self.assertEqual((done.returncode, done.stdout), (7, "[send]\n[two words]\n[]\n[a:b *]\n"))
        self.assertEqual(self.wrapper().returncode, 7)

    def test_plain_rex_opens_a_session_in_a_terminal(self):
        self.script("install.sh")
        self.write("tools/rex", "#!/bin/sh\necho real rex\n", 0o755)
        self.write(".local/bin/rex-agent", '#!/bin/sh\necho "agent $*"\n', 0o755)

        def typed(*args):
            return in_terminal([self.path(".local/bin/rex"), *args], env=self.env)[1]

        self.assertIn("real rex", typed())
        self.write(".local/bin/claude", "#!/bin/sh\n", 0o755)
        self.assertIn("agent home", typed())
        self.assertIn("real rex", typed("help"))
        os.rename(self.path(".local/bin/claude"), self.path(".local/bin/codex"))
        self.assertIn("agent home", typed())
        self.assertEqual(self.wrapper().stdout, "real rex\n")

    def test_wrapper_never_runs_itself(self):
        self.script("install.sh")
        folder = self.path(".local/bin")
        path = folder + ":" + self.env["PATH"]
        self.assertEqual(self.wrapper("ls", REX_BIN_DIR=folder, PATH=path).returncode, 127)
        found = self.wrapper("whoami", REX_BIN_DIR="", PATH=path + ":" + self.path("tools"))
        self.assertEqual((found.returncode, found.stdout), (0, "{}\n"))

    def test_leaves_a_rex_command_of_the_user(self):
        self.write(".local/bin/rex", "#!/bin/sh\necho mine\n", 0o755)
        self.assertIn("Use 'rex-agent ui'", self.script("install.sh"))
        self.script("uninstall.sh")
        self.assertEqual(self.read(".local/bin/rex"), "#!/bin/sh\necho mine\n")

    def test_codex_prints_the_list_on_a_phone(self):
        os.makedirs(self.path(".codex"))
        self.write(".zshrc", "export MINE=1")
        self.script("install.sh")
        self.script("install.sh")
        self.assertEqual(self.read(".zshrc").count("codex.zsh ] &&"), 1)
        self.assertTrue(self.read(".zshrc").startswith("export MINE=1\n"))
        self.write("tools/codex", '#!/bin/sh\necho "codex:$*"\n', 0o755)
        self.write(".local/bin/rex-agent", "#!/bin/sh\necho list\n", 0o755)
        env = dict(self.env, PATH=self.path("tools") + ":" + self.env["PATH"], REX_BLOCK="b1")

        def typed(command, **more):
            return in_terminal(["/bin/zsh", "-c", ". ~/.zshrc; " + command], env=dict(env, **more))[1]

        phone = "list\ncodex:--no-alt-screen -c tui.show_tooltips=false\n"
        self.assertEqual(typed("COLUMNS=48; codex"), phone)
        self.assertEqual(typed("COLUMNS=107; codex"), "codex:\n")
        self.assertEqual(typed("COLUMNS=48; codex resume 'a b'"), "codex:resume a b\n")
        self.assertEqual(typed("COLUMNS=48; codex", REX_BLOCK=""), "codex:\n")
        self.write(".local/bin/rex-agent", "#!/bin/sh\n# rex-agent\nexit 1\n", 0o755)
        self.assertEqual(typed("COLUMNS=48; codex"), "codex:\n")
        self.script("uninstall.sh")
        self.assertEqual(self.read(".zshrc").strip(), "export MINE=1")

    def test_wrapper_can_be_turned_off(self):
        self.script("install.sh")
        self.env["REX_AGENT_WRAPPER"] = "0"
        self.script("install.sh")
        self.assertFalse(os.path.exists(self.path(".local/bin/rex")))

    def test_an_update_keeps_what_is_off(self):
        self.env.update(REX_AGENT_WRAPPER="0", REX_AGENT_SKILL="0", REX_AGENT_HOOK="0")
        self.script("install.sh")
        for name in ("WRAPPER", "SKILL", "HOOK"):
            del self.env["REX_AGENT_" + name]
        self.script("install.sh")
        for gone in (".local/bin/rex", ".claude/skills/rex-agent", ".claude/settings.json"):
            self.assertFalse(os.path.exists(self.path(gone)), gone)
        self.env.update(REX_AGENT_WRAPPER="1", REX_AGENT_SKILL="1", REX_AGENT_HOOK="1")
        self.script("install.sh")
        for there in (".local/bin/rex", ".claude/skills/rex-agent", ".claude/settings.json"):
            self.assertTrue(os.path.exists(self.path(there)), there)

    def test_replaces_lists_that_cannot_restart(self):
        self.env["REX_BLOCK"] = "b1"
        self.script("install.sh")
        self.script("install.sh")
        self.assertNotIn("block close", self.read("calls"))
        self.write(".local/share/rex-agent/bin/rex_agent.py",
                   self.read(".local/share/rex-agent/bin/rex_agent.py").replace("def replaced", "def older").replace("= replaced()", "= older()"))
        self.script("install.sh")
        self.assertIn("block close -s s1 b1", self.read("calls"))

    def test_downloads_the_newest_release(self):
        self.write("tools/curl", """#!/bin/sh
echo "$*" >> "$HOME/curl.calls"
case "$*" in
  *releases/latest) printf "%s" "$LATEST" ;;
  *) exit 22 ;;
esac
""", 0o755)
        self.env["PATH"] = self.path("tools") + ":" + self.env["PATH"]
        for latest, ref in (("https://github.com/x/y/releases/tag/v9.1.0", "v9.1.0"), ("https://github.com/x/y/releases", "main")):
            with open(os.path.join(ROOT, "install.sh")) as f:
                done = subprocess.run(["/bin/sh"], stdin=f, env=dict(self.env, LATEST=latest), capture_output=True, text=True, timeout=60)
            self.assertIn("could not download", done.stderr)
            self.assertTrue(self.read("curl.calls").strip().endswith("/archive/%s.tar.gz" % ref), self.read("curl.calls"))

    def test_uninstall(self):
        self.write(".config/rex/init.lua", "-- mine\n")
        self.write(".claude/settings.json", json.dumps({"model": "x"}))
        self.script("install.sh")
        out = self.script("uninstall.sh")
        self.assertIn("rex-agent is removed.", out)
        for gone in (".local/bin/rex-agent", ".local/bin/sessions", ".local/bin/rex", ".local/share/rex-agent", ".cache/rex-agent",
                     ".claude/skills/rex-agent"):
            self.assertFalse(os.path.exists(self.path(gone)), gone)
        self.assertEqual(self.read(".config/rex/init.lua").strip(), "-- mine")
        self.assertEqual(json.loads(self.read(".claude/settings.json")), {"model": "x"})

    def test_history_is_copied_and_stays(self):
        self.write(".claude/projects/-a/s1.jsonl", '{"type":"user","message":{"content":"hello"}}\n')
        out = self.script("install.sh")
        self.assertIn("history --off stops it", out)
        self.assertIn("1 earlier conversation is ready to continue. Press l in the list", out)
        # The link that the move from ~/rex-sessions left goes with the uninstall. The history stays.
        kept = [self.path(".claude/projects", "".join(c if c.isalnum() else "-" for c in self.path(name))) for name in ("rex-sessions", "rex-agents")]
        os.makedirs(kept[1])
        for link, folder in ((self.path("rex-sessions"), self.path("rex-agents")), kept):
            os.symlink(folder, link)
        self.assertIn("stays in %s." % self.path("rex-agents"), self.script("uninstall.sh"))
        self.assertTrue(os.path.isfile(self.path("rex-agents/projects.noindex/-a/s1.jsonl")))
        self.assertEqual([os.path.lexists(self.path("rex-sessions")), os.path.lexists(kept[0]), os.path.isdir(kept[1])], [False, False, True])

    def test_history_can_be_off(self):
        self.write(".claude/projects/-a/s1.jsonl", "{}\n")
        self.env["REX_AGENT_HISTORY"] = "0"
        self.assertNotIn("rex-agents", self.script("install.sh"))
        del self.env["REX_AGENT_HISTORY"]
        self.assertNotIn("rex-agents", self.script("install.sh"))
        self.assertFalse(os.path.exists(self.path("rex-agents")))

    def test_uninstall_removes_an_old_install(self):
        self.old_install()
        self.write(".local/bin/sessions", '#!/bin/sh\n# %s\nexit 0\n' % OLD, 0o755)
        self.script("uninstall.sh")
        for gone in (".local/bin/sessions", ".local/share/" + OLD, ".cache/" + OLD, ".claude/skills/" + OLD):
            self.assertFalse(os.path.exists(self.path(gone)), gone)
        self.assertNotIn(OLD, self.read(".config/rex/init.lua"))


class Restart(unittest.TestCase):
    def test_the_rule_keeps_the_file_of_a_session(self):
        """The machine that tests a pull request has no Rex, so this test reads the file."""
        with open(os.path.join(ROOT, "rex", "rex-agent.lua")) as f:
            text = f.read()
        rule = 'rex.set("resume.trust.claude.flags.--append-system-prompt-file", { "keep", values = 1 })'
        self.assertIn(rule, text[text.index('if rawget(_G, "REX_AGENT_RESUME") ~= false then'):])

    @unittest.skipUnless(shutil.which("rex"), "needs Rex")
    def test_rex_starts_a_new_agent_again(self):
        def rules(before, after=""):
            with tempfile.NamedTemporaryFile("w", suffix=".lua") as f:
                f.write('%s\ndofile("%s")\n%s\n' % (before, os.path.join(ROOT, "rex", "rex-agent.lua"), after))
                f.flush()
                done = subprocess.run(["rex", "config", "check", f.name, "--json"], capture_output=True, text=True, timeout=60)
            found = json.loads(done.stdout)
            self.assertEqual(found["diagnostics"], [])
            return {r["name"]: r["rule"] for r in found["resume_rules"]}
        option = "--append-system-prompt-file"
        self.assertEqual(rules("")["claude"]["flags"][option], {"1": "keep", "values": 1})
        # A line of the user below the rex-agent line wins.
        own = rules("", 'rex.set("resume.trust.claude.flags.%s", { "drop", values = 1 })' % option)
        self.assertEqual(own["claude"]["flags"][option], {"1": "drop", "values": 1})
        self.assertIn("--model", rules("")["claude"]["flags"])
        self.assertEqual(rules("")["rex-agent"]["run"][1:], ["ui", "--docked"])
        off = rules("REX_AGENT_RESUME = false")
        self.assertNotIn(option, off["claude"]["flags"])
        self.assertNotIn("rex-agent", off)


if __name__ == "__main__":
    unittest.main()
