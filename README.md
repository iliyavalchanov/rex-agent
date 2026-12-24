# rex-agent

rex-agent turns the [Rex](https://rex.superlogical.com) terminal into an agent orchestrator. Run Claude Code and Codex side by side, each on its own subscription. See every agent in one list, in every tab. Jump to the one that needs you, start a new one with one key, and tell one orchestrator what the others must do.

![A click on a line in the agents list switches Rex to the tab of that agent](site/assets/demo.gif)

Website: [rex.iliya.ai](https://rex.iliya.ai) · [Release notes](https://rex.iliya.ai/releases) · [Facts for AI agents](https://rex.iliya.ai/llms.txt)

Not sure if it is for you? Tell your agent: `Read https://rex.iliya.ai/llms.txt and tell me why I should use rex-agent, and why I should not.`

## Install

Open a pane in Rex and run:

```sh
curl -fsSL https://rex.iliya.ai/install.sh | sh
```

The list opens in every tab. You need macOS, Rex, and Claude Code or Codex. Codex must be version 0.163 or newer. The Mac also needs Python 3.8 or newer, which comes with the Xcode command line tools.

To let an agent install it, paste this into an agent that runs in Rex:

```text
Install rex-agent for me. Run `curl -fsSL https://rex.iliya.ai/install.sh | sh` in this Rex pane, then run `rex-agent doctor` and tell me what changed on my machine.
```

## What you get

![The Rex window with the agents list above the top-right pane](site/assets/screenshot.png)

- **The list, in every tab.** A compact pane sits above your top-right pane. It has one line per agent, grouped by state, and it updates when an agent changes state. A new tab gets its own list, and so does a new Rex session. Close the list in a tab, and that tab stays without it.
- **A Rex session for each project.** A new agent opens in the Rex session of its project, and rex-agent makes that Rex session when it is missing. The project is the repository of the folder, and a worktree counts as its repository. The Rex session has the name of the repository, so the sidebar of Rex shows your agents by project. Agents in no repository, such as those of the New agent button, open in the Rex session `general`. That is the Rex session that you had before. The list shows the agents of every Rex session, and takes you to each of them. An agent that you start by hand stays in the tab where you started it, and so do the tabs that are open already.
- **Your agents inside Claude Code.** A new Claude Code agent shows the list above its prompt until you send the first message, and the list pane of that tab closes for that time. Press Down at the empty prompt to choose an agent, then Enter to go to it, `i` to make it idle, `g` to change the project view, Esc to leave. A digit at the empty prompt goes to that line. In the fullscreen view of Claude Code a click does the same. On a small screen, such as a phone with its keyboard open, the list leaves out the group titles, so more agents fit. When you send the first message, the list moves back to its pane on the right. When rex-agent opens the agent itself, no list pane opens before that message. To have the list at the side earlier, click `[→ side]` beside the `[-]` of Claude Code, or press Down and then `p`. One line stays above the prompt, and `[← here]` in it brings the list back. When you close the pane at the side, the list also comes back.
- **A new agent with one key.** Click or tap "New agent" at the bottom of the list, press `n` there, or press Cmd+Shift+A in any pane. A new tab opens at once in the Rex session `general`, with Claude Code or Codex ready for your text, in `~/rex-agents`, with your own model and settings. The folder is always the same one, so the agent can work on anything. For an agent in the folder of a project, start `claude` or `codex` there yourself. It is a normal agent, and your agents show above its prompt. While it has no message yet, the button goes back to it, so empty tabs do not add up. A new agent is told which agents are open and in which folders, and to look before it changes files where another agent works. Press Tab in the list, or click the name beside the buttons, to switch both buttons between Claude Code and Codex. The list remembers your choice and names it beside the buttons.
- **One orchestrator, in a place of its own.** Click or tap "Orchestrate", press `o` in the list, or press Cmd+Shift+J in any pane. Rex takes you to the orchestrator: one Claude Code or Codex agent in a tab of its own, in the Rex session `orchestrator`, with the list beside it. It is the real input of that agent, so everything works there: slash commands, skills, pictures, `@` files and the history of your prompts. From the list you can write at once, also while it starts. It knows your other agents: what each one does, its last reply, and the last ones you closed. So you can ask "which agent waits for me?", "start three agents in the api repo, one per failing test", "tell the calendar one that staging is fixed" or "close everything that is done". On a phone it fills the screen. Press Cmd+Shift+J again, or Esc at its empty prompt in Claude Code, and Rex takes you back to the pane that you came from. The orchestrator stays open and keeps running, and the list shows beside the button if it works, has an answer or needs you. The whole Mac has one, so each call goes to the same conversation. It ends when you exit it, and the next call starts a new one.
- **Your agents above Codex.** Codex cannot draw the list itself, so the list pane stands above a new Codex agent. All its keys and clicks work there. When you send the first message, the pane moves back to the right. `[→ side]` in its first line, or `p` in the list, moves it there earlier, and `[↑ above]` moves it back. A narrow tab has no room at the side, so it has no button. On a phone, Rex shows one pane at a time. So `codex` prints a short list there, and Codex starts under it.
- **Every closed conversation, one key away.** Press `l` in the list, or click "l conversations" at the bottom. You see the closed conversations of Claude Code and Codex, newest first. Type to search their titles, folders and texts. Press Enter to continue the selected one in a new tab. Press Tab to open a copy: a new agent with the whole conversation, while the old one stays as it was. With the mouse or on a phone, one click selects a conversation and a second one continues it, and both buttons take a click too. The installer reads the conversations that you already have, so the screen is useful from the first minute.
- **A memory of every conversation.** Claude Code deletes a conversation after about 30 days. rex-agent keeps a copy of each Claude Code and Codex conversation in `~/rex-agents`, with an index, on your Mac only. Ask the orchestrator "what did we decide about the pricing page?" or "continue the calendar work from October". It finds the old conversation, reads it and can open it again, also when it was deleted.
- **`rex` opens an agent that knows everything.** Type `rex` in a terminal. Claude Code starts in that pane, in `~/rex-agents`, or Codex when Claude Code is not installed. It has the state of every open agent and the index of every saved conversation, of Claude Code and of Codex, in its context: date, folder and title. Ask "what did I work on last week?", "what waits for me?" or "continue the October pricing work". `rex help` prints the help of Rex.
- **At most 25 agents at once.** Every open agent counts, also the ones you started by hand. Ask for 30, and the rest wait in a queue. Each one starts when an agent closes.
- **Claude Code and Codex.** Both stand in the same list, and each line says which one it is when both run. Jump, show, tell, press, close and idle work on both. Claude Code uses your Claude plan and Codex your ChatGPT plan, with the logins you already have. Every feature works with both. Where Codex has no equal part, rex-agent does the closest thing, and "How it works" says what differs.
- **Click to go there.** A click on a line switches Rex to that agent's tab and focuses its pane. The arrow keys and Enter do the same, and so do the keys 1 to 9.
- **Shortcuts on one key.** Press `s` in the list, or click "s shortcuts" at the bottom, to see every key and the version of rex-agent. Press `s` again to go back.
- **Project names.** Every agent that is not idle starts with the name of its project, and agents of one project stand together. Press `g` in the list to add the names to the idle agents too, and press it again to hide all names. The project is the repository of the agent's folder, or the folder itself outside a repository. The list remembers the choice.
- **Your plan limits.** One line at the bottom of the list shows how much of your Claude plan is used and when it resets. While a Codex agent is open, a second line shows the same for your ChatGPT plan. When you switch the buttons to Codex with Tab and no Codex agent is open, the line shows your ChatGPT plan instead. The line has the week, a model with its own weekly limit such as Fable, and the 5-hour limit when your plan has one. A limit turns yellow at 75% and red at 90%.
- **A ship mark.** An agent that made a commit and did not push it shows 🚢 in place of its state mark while it rests. So you see which agents wait for your word to ship.
- **A merged mark.** The ✔ of a done agent is purple, not green, when its last work was to merge its pull request, in Claude Code and in Codex. A new commit, or an edit after your next message, makes it green again.
- **Agents you can close.** rex-agent notes each `done` agent that asks you for nothing. The table, Cmd+J and each agent that you start from the list name these agents, so "close the agents with nothing left to do" works.
- **A goal mark.** An agent with an active `/goal` shows ◎ beside its mark. So you see which agents keep working by themselves.
- **A cost mark.** An agent that runs on the most expensive kind of model shows $ after its age, in Claude Code and in Codex. So you see which agents use up your plan fastest.
- **Idle means asleep.** An idle agent uses no memory. Its process ends and its tab closes, and its line stays in the list. Enter or a click on the line opens the conversation again in a new tab, and `rex-agent tell` opens it with your message. Press `i` in the list to make the selected agent idle. An agent that was done or idle for one day goes to sleep by itself. An agent stays open when a background task of it runs, when it has an active goal, when its prompt holds text that you did not send, or when it is the agent on your screen. It also stays open when the history is off (`rex-agent history --off`), because the line opens the conversation from the history. The 25 places count only the open agents. Press `x` on the line of an idle agent to remove it from the list; the conversation stays under `l`. This works the same for Claude Code and Codex.
- **Reminders.** Press `m` on an agent in the list, pick a time (in 3 hours, tomorrow morning, in 2 days, next week) or type one (`2h`, `fri 14:00`, `21 dec`), and add a note if you like. At that time the agent comes back to the top of the list under REMINDERS, with your note and the sound. Enter goes there and ends the reminder, and so does a click in its pane. For a closed agent, Enter or a click on its line opens its conversation again in a new tab. `rex-agent go` and the list inside Claude Code do the same. You can also set a reminder on a conversation that is closed already: press Ctrl+R on it in the closed conversations (`l`), or give its history ID to `rex-agent remind --session`. `x` removes a reminder. An agent that waits for a reminder shows ◷ after its topic.
- **Agents propose, you decide.** An agent can only propose a reminder for itself, for example "retry this in 2 days", with `rex-agent remind 2d "retry"`. The list then asks you: `y` sets it, `e` lets you pick another time, `n` dismisses it. Nothing is set until you answer. This works the same in Claude Code and in Codex. In your own terminal the command sets the reminder at once, and `rex-agent remind --list` and `--cancel` show and remove them.
- **The highlight follows you.** The list in each tab highlights the agent that is open in that tab.
- **One sound when an agent wants you.** The list plays a short sound when an agent moves to `done` or `needs you`. You can turn it off, or run a command of your own in its place.
- **Pane labels that follow.** The label of an agent's pane in Rex shows its topic. It follows when the topic changes, for example after `/rename`, and it goes back to `shell` when the agent exits. A label that you set by hand stays.
- **Cmd+J picker.** Press Cmd+J anywhere in Rex, type a few letters of an agent's topic and press Enter.
- **A skill for Claude Code and Codex.** Ask any agent "what waits for me?" and it reports on the others. It can pass your instruction to another agent or close one. Those two actions go through the normal permission prompt of the agent. Codex runs commands in a sandbox that blocks the way to Rex, so it asks you for the other commands too.
- **A command for your scripts.** `rex-agent --json` gives the same list to your own scripts. `rex-agent | cat` prints it as a table.

| Mark | State | Meaning |
| --- | --- | --- |
| ▲ | needs you | The agent waits for a permission, an answer or a login. |
| ✔ | done | The agent finished a turn in the last day, and you did not make it idle. It is open. |
| ● | working | The agent runs. |
| ○ | idle | The agent sleeps: no process runs, and Enter opens it again. You made it idle, or its turn ended more than a day ago. An agent that ran no turn yet, or that cannot sleep yet, is idle and open. The idle agents stand in the order of your last message, newest first, and the time on the line counts from it. |
| ✖ | failed | The agent stopped with an error. |

🚢 in place of the mark of a `done` or `idle` agent: the agent made a commit that no remote branch holds yet. The state mark comes back when the commit is pushed.

`[nothing left to do]` in the table from `rex-agent | cat`, on a `done` agent: its last reply asks you for nothing, it has no commit to push that rex-agent knows of, no active goal and no background task. Cmd+J shows the same. The list has no mark for it. rex-agent reads this from the text of the last reply, so it can miss a request that is not written as a question. An agent that you interrupted does not get it, and an `idle` agent never does.

◉ beside an agent's mark: the agent ended its turn and a background task of its own still runs, for example a wait for CI. A Claude Code agent starts again by itself when the task ends. A Codex agent does not. Claude Code reports some of these agents as working, so the mark can stand beside ● too.

◎ beside the mark: the agent has an active goal, set with `/goal`. The mark goes away when the goal is met or cleared.

$ after the age: the agent runs on Fable or Mythos in Claude Code, or on Astra or Daybreak Red in Codex. The mark follows `/model` in Claude Code at once and in Codex at the next turn. An agent has no mark before its first reply. A Codex agent also has none when another Codex agent in the same folder has the same topic, because rex-agent cannot tell the two apart.

![After the click, Rex shows the tab of the agent that waits for a permission](site/assets/screenshot-jump.png)

![The orchestrator, after it reported on three agents](site/assets/orchestrate.jpg)

![The closed conversations that match a search](site/assets/sessions.jpg)

## Commands

| Command | What it does |
| --- | --- |
| `rex-agent` | Open the list in the pane you are in. `rex-agent ui` and `rex ui` do the same. |
| `rex-agent \| cat` | Print every agent as a table: state, age, tab, pane and topic. |
| `rex-agent --json --detail` | The same agents as JSON, with the last prompt and the end of the last reply. |
| `rex-agent dock` | Add the list to every tab that has none. With `--tab BLOCK`, only to the tab that holds that pane. |
| `rex-agent undock` | Close the list in every tab. With `--tab BLOCK`, only in the tab that holds that pane, and only when no other agent is in that tab and another list stays open. |
| `rex-agent go NAME` | Switch Rex to an agent. A closed conversation with a due reminder opens again in a new tab. |
| `rex-agent show NAME` | Print the end of an agent's screen. |
| `rex-agent tell NAME "text"` | Type text into an agent's prompt and press Enter. |
| `rex-agent press NAME KEY...` | Press keys in an agent, for example `1`, `enter` or `esc`. |
| `rex-agent start --dir FOLDER "prompt"` | Start an agent in a new tab. `--agent codex` starts Codex, `--name` names it, `--model` sets its model, `--image FILE` adds a picture and `--beside NAME` opens it next to an agent. `--batch` takes a JSON list and starts many. |
| `rex-agent queue` | Print the agents that wait for a place. `--clear` empties the queue. |
| `rex-agent home` | Open an agent in the pane you are in that knows every open agent and every saved conversation. Plain `rex` does the same. `--agent codex` opens Codex when both are installed. |
| `rex-agent ask "text"` | Open an agent in a new tab that knows your other agents, and go to it. `--dir FOLDER` sets its folder. `--agent claude` or `--agent codex` sets the agent. Without it, the last choice in the list counts. |
| `rex-agent history "words"` | Search every saved conversation. Without words, print the last ones. |
| `rex-agent history --show ID` | Print the messages of a saved conversation. Add words to see only the messages that hold them. |
| `rex-agent history --resume ID` | Open a saved conversation in a new tab. Add a text to send it as the next prompt, `--fork` to open a copy and leave the conversation as it is, and `--dir` when its folder moved. |
| `rex-agent history --import FOLDER` | Add the conversations of an older copy of `~/.claude/projects` or `~/.codex/sessions`. |
| `rex-agent history --off` | Stop the copying. `--on` starts it again. |
| `rex-agent close NAME` | Exit an agent, close its pane and print the command that resumes its conversation. For an idle agent: remove its line from the list. |
| `rex-agent idle NAME` | Make a `done` agent idle: it exits, its tab closes and its line stays in the list. Without `NAME`, the agent that runs the command goes idle when its turn ends. `rex-agent go NAME` opens an idle agent again. |
| `rex-agent limits` | Print the plan limits. `--off` hides them and stops loading them, `--on` brings them back. |
| `rex-agent sound` | Play the sound for an agent that is done or needs you. `--off` turns it off, `--on` turns it on again. |
| `rex-agent label` | Set each agent pane's label to its topic, also where you set a label by hand. |
| `rex-agent label --reset` | Set the labels back to `shell`. The list then leaves them alone until you run `rex-agent label`. |
| `rex-agent update` | Install the newest version. `--off` stops the hourly check for a new version, `--on` starts it again. |
| `rex-agent doctor` | Check the installation and say what to fix. |

`NAME` is the name of an agent from the list, or any text that matches exactly one name or topic.

`tell` and `close` refuse when the target waits for an answer, or when its prompt box holds text that was not sent. They also refuse to act on the pane they run in.

## What the installer changes

| Path | Content |
| --- | --- |
| `~/.local/share/rex-agent` | The files of this repo that the tool needs. |
| `~/.local/bin/rex-agent` | The command. |
| `~/.local/bin/sessions` | A second name for the command. The installer leaves a `sessions` of yours alone. |
| `~/.local/bin/rex` | A small wrapper. Plain `rex` opens a Claude Code or Codex agent and `rex ui` opens the list. Every other command goes to Rex. The installer leaves a `rex` of yours alone. |
| `~/.config/rex/init.lua` | One line at the end. It loads `rex/rex-agent.lua`, which defines the picker, the jump and the keys: Cmd+J, Cmd+Shift+J, Cmd+Shift+A and Cmd+R. |
| `~/.claude/skills/rex-agent` | The skill, and the files that draw the list of agents above the prompt of Claude Code. |
| `~/.claude/settings.json` | One hook after Bash commands. It notes each commit that an agent makes, for the ship mark. |
| `~/.claude.json` | One value, the first time that plain `rex` or a button of the list opens Claude Code: the folder `~/rex-agents` is trusted. No other folder changes. |
| `~/.zshrc` | One line at the end, only when `~/.codex` exists. It loads a small `codex` function that prints the list on a phone. |
| `~/.agents/skills/rex-agent` | The skill for Codex. Only when `~/.codex` exists. |
| `~/.codex/hooks.json` | One hook after shell commands, for the ship mark. Codex asks you once to trust it. The list works without it. |
| `~/rex-agents` | A copy of your Claude Code and Codex conversations, `INDEX.md` and the search index. Only your user account can read the folder. |
| `~/.cache/rex-agent` | A small file with the target of the last jump, one small file per commit that waits to ship, the state that the open lists share, the queue, and what each agent that you started from the list was told about the others. Only your user account can read that last part. |

The installer keeps a copy of your `init.lua`, of your `settings.json`, of your `hooks.json` and of your `.zshrc` next to each file before it changes it. Everything runs on your Mac. Once an hour, the list asks GitHub for the number of the newest version. This tool sends nothing else to a server itself. For the plan limits, it runs Claude Code with your own login. The orchestrator sends to Anthropic, or to OpenAI for Codex, your message, the list of agents with the end of each last reply, the titles of the last closed conversations, and what it reads in your history. A new Claude Code agent from the button sends the name, state and folder of each open agent. Transcripts can hold secrets that an agent read or printed, so do not share `~/rex-agents` or put it in a public repository.

## Settings

- **Another key for the picker.** Put `REX_AGENT_KEY = "cmd+shift+j"` in your `init.lua`, above the rex-agent line. Use `false` for no key.
- **Another key for the orchestrator.** Put `REX_AGENT_INPUT_KEY = "cmd+shift+k"` in your `init.lua`, above the rex-agent line. Use `false` for no key.
- **Another key for the list.** Cmd+R in any pane goes to the list of its tab, and again back to that pane. Put `REX_AGENT_FOCUS_KEY = "cmd+shift+l"` in your `init.lua`, above the rex-agent line. Use `false` for no key.
- **Another key for a new agent.** Put `REX_AGENT_NEW_KEY = "cmd+shift+e"` in your `init.lua`, above the rex-agent line. Use `false` for no key.
- **Agents after a restart.** Rex starts your Claude Code agents again when the Mac restarts. For that, rex-agent adds one option, `--append-system-prompt-file`, to the rule that Rex has for Claude Code, and a rule for the list. An agent that you started with that option yourself comes back with its file too. To change that, set the option in a line of your own below the rex-agent line, because the last line wins. Put `REX_AGENT_RESUME = false` in your `init.lua`, above the rex-agent line, to turn both off, for example when you wrote your own rule for Claude Code. Rex does not start Codex again yet, so a Codex agent comes back as a shell. Press `l` in the list to open it again.
- **No agent on plain `rex`, and no `rex ui`.** Run the installer with `REX_AGENT_WRAPPER=0`. `rex-agent home` and `rex-agent ui` still work. An update keeps this choice and the choices below. The value `1` turns a part on again.
- **No skill.** Run the installer with `REX_AGENT_SKILL=0`.
- **No list inside Claude Code, or above Codex.** Run the installer with `REX_AGENT_ROW=0`. This also takes the line out of `~/.zshrc`. The list pane then stays on the right in every tab.
- **No ship mark.** Run the installer with `REX_AGENT_HOOK=0`. `rex-agent hook --remove` takes the hook out later and `rex-agent hook --install` puts it back.
- **No history.** Run the installer with `REX_AGENT_HISTORY=0`, or run `rex-agent history --off`. The copies that exist stay until you delete `~/rex-agents`.
- **No limits.** Run the installer with `REX_AGENT_LIMITS=0`, or run `rex-agent limits --off`.
- **No check for a new version.** Run `rex-agent update --off`. `rex-agent update` still installs the newest version.
- **No sound.** Run the installer with `REX_AGENT_SOUND=0`, or run `rex-agent sound --off`.
- **No agent that waits for New agent.** Run the installer with `REX_AGENT_SPARE=0`, or run `rex-agent spare --off`. New agent then starts the agent when you press it, and you wait a few seconds for its prompt.
- **Your own alert.** It replaces the sound. Put an executable file at `~/.config/rex-agent/alert`. The list runs it once when an agent moves to `done` or `needs you`, with the state, the name of the agent and the topic as arguments. An agent with an active goal alerts only when the goal is met. Use it for another sound or a notification. The list must be open for the sound or the alert to run.
- **No labels.** Run `rex-agent label --reset`. `rex-agent label` turns them on again.
- **Other folders.** The tool follows `CLAUDE_CONFIG_DIR` and `REX_CONFIG` when you set them.

## Update and remove

When a new version is out, the list shows an **Update** button at the bottom. Click it or press `u`. `rex-agent update` does the same from a shell. The open lists restart by themselves, and your settings stay. Your agents are not touched.

A version before 1.17 has no button. Run the install command again to update it.

This project was rex-claude-sessions before version 1.9. The install command also moves that install to the new name: the files, the settings, the skill and the hook. `sessions` still works as a second name for `rex-agent`. The old setting names `CLAUDE_SESSIONS_KEY` and `REX_CLAUDE_SESSIONS_*` still work too. The Rex actions have new names: `rex_agent_pick`, `rex_agent_go` and `rex_agent_list`. If you bound a key to an old action name yourself, change it.

To remove everything:

```sh
sh ~/.local/share/rex-agent/uninstall.sh
```

This leaves `~/rex-agents` in place, because it can hold the only copy of your older conversations. Delete the folder if you do not want it.

## How it works

- **Reminders.** `~/.cache/rex-agent/reminders.json` keeps the reminders and the proposals. The open list checks them, so a reminder comes due while Rex runs, within half a minute of its time. When Rex is closed at that time, the reminder shows when Rex opens again. A command that Claude Code or Codex runs has `CLAUDECODE` or `CODEX_THREAD_ID` in its environment, so `rex-agent remind` makes a proposal there, and a reminder in any other terminal.

- **Agents.** `rex-agent` asks Rex for every pane, its foreground process and its title, in one call. It matches the processes with the files that Claude Code keeps in `~/.claude/sessions`.
- **One process for all lists.** The first list that opens starts `rex-agent share` in the background. It listens to Rex, writes what it finds to `~/.cache/rex-agent`, and every list reads that. It also plays the sound, names the panes and copies the conversations. It ends a few seconds after the last list closes.
- **Codex.** Rex names the program of each pane, and Codex reports its state like Claude Code does. Its title gives the topic. Codex has no option for a name, so rex-agent remembers the name that you give with `--name`. The last reply, the command that resumes a closed conversation, the goal, the plan limits and the history come from the databases and the transcripts in `~/.codex`. Their format is not documented, so a new version of Codex can break these parts. Codex does not say which conversation runs in a pane. rex-agent finds it by its folder and its topic. When two agents have the same folder and the same topic, it shows none of these parts for them.
- **The list above Codex.** A Codex agent that rests and has no topic yet got no message. Then the open list moves the list pane above it, and back after the first message. It moves the pane only when no other agent is in that tab. When rex-agent opens the Codex agent itself, the list stands above it from the start.
- **The list above Codex on a phone.** The function in zsh works when you type `codex` with nothing after it, in a Rex pane with fewer than 60 columns. It prints the agents as text and starts Codex with `--no-alt-screen`, so that the text stays above its prompt. It also turns off the welcome tips for that start, because both do not fit on the screen. The text does not change after that, and a tap on it does nothing. In every other case the function starts Codex as usual. When you have your own alias or function with the name `codex`, rex-agent leaves it alone. Other shells do not have this list.
- **The login of Codex.** Codex reports no state while it waits for your login. So the list reads the screen of such a pane and shows `needs you`.
- **States.** Claude Code and Codex report their state to the terminal with the Program Status Protocol. Rex keeps that state per pane, and the list reads it from Rex. They report `done` at the end of a turn, and never that you read the result. So the list decides when an agent is idle: the `i` key, `rex-agent idle`, or one day with no new turn. An idle agent sleeps. rex-agent types `/exit` into it, closes its pane and keeps a note of the conversation in `~/.cache/rex-agent/asleep.json`. The line in the list comes from that note. To wake it, rex-agent starts `claude --resume` or `codex resume` in a new tab, in the Rex session of its project. An agent that cannot sleep, because of a task, a goal or unsent text, gets the idle report written to its pane's terminal, and Rex keeps it like any other report.
- **The list.** It is one Python file with no dependencies. It listens to `rex events`, so it redraws when a state changes and stays idle between changes. Only one of the open lists asks Rex. It keeps the result in `~/.cache/rex-agent`, and the lists in the other tabs read it there. When that list closes, another one takes over.
- **The orchestrator.** When you press `o`, rex-agent starts `claude` or `codex` with your own login, model and permission mode, in `~/rex-agents`, in a tab of its own in the Rex session `orchestrator`. rex-agent makes that Rex session when it is missing. What you type before the prompt box is there stays in the list and goes to the agent then, and then Rex goes to that tab. Cmd+Shift+J in a pane goes there at once. rex-agent finds the orchestrator by its label, `Orchestrator`, and the whole Mac has one. An orchestrator of a version before 1.36.0 stood under a list or in no tab, one for each Rex session. At the next call, the first one moves to the new place with its conversation, and the others close. rex-agent notes the pane that you came from, and the key takes you back to it. When that pane is gone, the focus goes to the list beside the orchestrator. On a phone the orchestrator is alone in its tab, because a phone shows one pane at a time. It is not a line in the list and does not count for the ceiling of 25. rex-agent adds one thing, a file. Claude Code gets it with `--append-system-prompt-file`. Codex has no such option, so it reads the file as `AGENTS.override.md` in that folder. It holds the open agents with their last prompt and the end of their last reply, the last 20 closed conversations, and the `rex-agent` commands. That is the state at the start, so the orchestrator is told to ask for the state now before each answer. It is told to act on other agents only when that serves what you asked for, and then without asking you again. The permission mode of the agent still applies. Esc at the empty prompt works only in Claude Code and only while no turn runs, because Codex has no way to give that key to rex-agent. `rex-agent ask "text"` opens an agent of its own in a new tab with the same file. At the ceiling of 25 agents it puts its message in the queue, and the tab opens in the background later.
- **The Rex session of a project.** `rex-agent start`, the queue, `rex-agent ask`, the New agent button and a closed conversation that opens again all open their tab in the Rex session of the folder. rex-agent finds the repository with `git rev-parse --git-common-dir`, so a worktree counts as its repository. It keeps the ID of the Rex session of each repository in `~/.cache/rex-agent/places.json`, because you can rename a Rex session, and two repositories can have one name. The second repository with a name gets `name-2`. When the Rex session is closed, rex-agent takes one that has the name of the repository, or makes a new one. A folder in no repository, your home folder and `~/rex-agents` go to `general`. The first time, rex-agent takes the Rex session that you are in for that. It gives it the name `general` only when it still has a name that Rex chose, such as `quiet-meadow`. `--beside` opens a pane in the Rex session of the agent that it stands beside. All of this is the same for Claude Code and Codex.
- **A new agent.** The button starts `claude` or `codex` in a new tab, in `~/rex-agents`. It gets a short text: the name, state and folder of each open agent, and the rule to look before it changes files where another agent works. Claude Code gets the text with `--append-system-prompt-file`. Codex reads it from `AGENTS.override.md` in that folder, as with plain `rex`. At the ceiling of 25 agents the button opens nothing. So that the tab opens at once, rex-agent keeps one agent of the chosen kind started in no tab, with the label `rex-agent spare`. The whole Mac has one, in the Rex session `general`. The button gives it a tab of its own, and the list starts the next one. Each one starts again after 30 minutes, so that its text about the other agents and its version of the agent do not get old. A waiting agent is not a line in the list and does not count for the ceiling. It costs one idle `claude` or `codex` process. Tab in the list closes it and starts one of the other agent. Codex reads `AGENTS.override.md` when it starts, so a later start of plain `rex` or the orchestrator does not change what a waiting Codex knows.
- **After a restart.** Rex starts a program again only when its rule lists every option that the program had. The rule for Claude Code does not list `--append-system-prompt-file`, so `rex/rex-agent.lua` adds it. The agent comes back with its conversation and with the same file, because the file also holds the rules of the agent, such as those of the orchestrator. The state of the other agents in that file is old by then. The file gives its date and the command that prints the state now. rex-agent deletes these files after 30 days, but not the file of an agent that still runs. Rex does not start Codex again yet, because Codex does not tell Rex how to do that. The tab of a Codex agent comes back as a shell in the same folder. Its conversation is in the closed conversations (`l`), and Enter there opens it again. An agent that got no message has no conversation, so it does not come back. Its pane is a shell then, and the New agent button does not use it. The list does not tell Rex how to start it again, so a second rule finds it by its command line. Rex then runs it in a shell, and the list closes its pane when it ends.
- **Plain `rex`.** The wrapper runs `rex-agent home`, which copies the newest conversations, writes the context to a file and starts the agent in `~/rex-agents`. Claude Code gets the file with `--append-system-prompt-file`. Codex has no such option, so it reads the file as `AGENTS.override.md` in that folder. The context holds the same open agents as for the orchestrator, and one line for each saved conversation, at most the newest 1,000. The index uses about 30 tokens per conversation. The agent does not ask if you trust the folder, because rex-agent made it and puts only data there. For Claude Code, rex-agent sets `hasTrustDialogAccepted` for this one folder in `~/.claude.json`. For Codex, it passes the trust as an option at each start. If the folder holds settings that can run code (`.claude`, `.mcp.json` or `.codex`), rex-agent does not do this, and the agent can ask. Without a terminal, for example in a script, or without an agent, plain `rex` goes to Rex as before.
- **The history.** One of the open lists copies the changed files of `~/.claude/projects`, and of `sessions` and `archived_sessions` in `~/.codex`, in the background, every 10 minutes and after an agent closes. `rex-agent history` does the same before it answers. On an APFS disk a copy shares the blocks of the original, so it takes almost no space until Claude Code deletes the original. Nothing is ever deleted from the history. The index holds your prompts and the replies of the agents, not the output of tools. It is an SQLite file that rex-agent builds again when it is missing. The folders with the copies are named `projects.noindex` and `codex.noindex`, so that Spotlight does not index your transcripts. `--resume` puts a deleted conversation back in its place first. It takes an archived Codex conversation out of the archive.
- **The folder `~/rex-agents`.** Before version 1.37.0 its name was `~/rex-sessions`. The first `rex-agent` command of the new version moves the folder with all that it holds, and you do nothing for it. An agent that runs in the folder at that moment still knows it by the old name, so rex-agent leaves a link at `~/rex-sessions` for it. Claude Code keeps the conversations, the memory and the settings of a folder under the path of the folder. So rex-agent also gives the new name to that folder in `~/.claude/projects`, with a link at the old name, and it copies the entry of the folder in `~/.claude.json`. Then a new agent has the memory, and an agent from before comes back with its conversation after a restart. The list removes both links when the last agent from before the move is closed. A conversation that you had in `~/rex-sessions` opens in `~/rex-agents`, for Claude Code and for Codex. When `~/rex-agents` is there already, nothing moves. The uninstaller removes the links.
- **The conversations screen.** It reads the same index as `rex-agent history`, and copies the newest conversations each time that it opens. It leaves out the conversations of the open agents, runs that a script started (`claude -p` and `codex exec`), and conversations in a temporary folder. `rex-agent history` still finds those. Claude Code makes the title of a conversation itself. A Codex conversation has its name, or else its first prompt. Enter runs `claude --resume` or `codex resume`, and Tab runs `claude --resume ID --fork-session` or `codex fork`. A copy stays with the same agent, because neither one reads the conversations of the other. When the folder of a conversation is gone, the conversation opens in the nearest folder above it that still exists, and the list says so. At the ceiling of 25 agents nothing opens. The short list above the prompt of a new Claude Code agent, and the printed list above Codex on a phone, have no `l` key, because the search needs a screen of its own. Claude Code deletes a conversation after about 30 days, so on a new install the index starts there, and it keeps everything from then on.
- **The ceiling.** `rex-agent start` holds it, under a lock, so it also holds when many commands start agents at once. The open list starts the agents in the queue. An agent that you start by hand is never stopped, but it takes a place. The queue holds 50 agents for at most one day.
- **The ship mark.** Claude Code and Codex run `rex-agent hook` in the background after each shell command. When the command made a commit, the hook notes that commit for the agent. The list then asks git whether a remote branch holds the commit, and shows 🚢 until one does. A repository with no remote gets no mark.
- **The merged mark.** The list reads the transcript of each done agent, so it needs no hook. The agent must have run `gh pr merge`, and a later output must show the merge, for example `MERGED` from `gh pr view`. Without that proof the mark stays green. A merge on the GitHub site does not count.
- **The limits.** One of the open lists runs `claude -p "/usage"`, at most once in 10 minutes and only while an agent works. That command calls no model, so it uses none of your plan. Claude Code saves the result in its `.claude.json`, and the list reads it there. When the numbers are more than 30 minutes old, the line shows their age. `r` in the list loads them again. The format of that file is not documented, so a new version of Claude Code can break this line. The rest of the list does not depend on it.
- **The limits of Codex.** Codex notes the limits in the transcript of a conversation after each reply. The list reads the newest note, so it starts no program for them. They change only when you use Codex on this Mac.
- **The background mark of Codex.** Codex shows the number of its background terminals on its screen and reports it nowhere else. So the list reads the screen of each Codex agent that rests.
- **The labels.** The list remembers each label that it set, or that already equals the topic. It changes only those labels and the plain `shell` label. So a label that you typed yourself is never replaced, except by `rex-agent label`.
- **The focus.** Rex names a tab after its focused pane. So when you leave a tab while its list has the focus, the list gives the focus back to the pane that had it before. The tab then shows the name of that agent, and you can type to the agent when you come back. When you close the tab that you are in, Rex shows another tab. The list in that tab takes the focus, so you can choose the next agent with the arrow keys at once. After the last tab of a Rex session, Rex shows another Rex session, and the list asks the Mac app which one. It does so only when an agent ran in that tab, because nothing reports whether a last tab was on screen. When you close the last pane beside a list, the tab closes at once. The Rex app can undo a close, so it takes the pane out of the tab first and ends its program later. The list does not wait for that end. A tab that closes in the background changes nothing, and neither does a tab that `rex-agent close` closes.
- **The jump.** The Rex app does not change its visible tab when the command line moves the focus. So the list writes the target to a file and asks the app to run one of its own actions through AppleScript: `tell application "Rex" to perform "rex_agent_go"`. That action focuses the pane and selects its tab. When Rex on another device, such as an iPhone, holds the list's pane, the list asks that app to select the tab instead. That needs Remote Control in the Rex settings on that device.

## When something does not work

Run `rex-agent doctor` first. It checks Rex, the line in `init.lua`, the Claude Code folder and the version of Codex.

- **A click focuses the pane, but the tab does not change.** Run `rex config reload`. If macOS asks to let Rex control Rex, allow it.
- **A tap on the iPhone does not go to the agent.** Turn on Remote Control in the Rex app on the iPhone: Settings, General.
- **The list is gone.** Run `rex-agent dock`, or open the Rex command palette and choose "Rex Agent: Open List".
- **A closed tab.** Rex runs a closed tab for about a minute more, so that you can undo the close. The list hides its agent at once, and shows it again if you undo the close.
- **An agent shows "outside Rex".** It runs in another terminal. The list shows it, but there is no pane to go to.
- **An agent has a commit that is not pushed, but no 🚢.** The agent started before the hook was installed, so its commits were not noted. Start the agent again and the next commit gets the mark.

Tested with Rex 1.0, Claude Code 2.1 and Codex 0.177 on macOS.

## The demo

The recording and the screenshots show a demo workspace with made-up agents. `python3 demo/setup.py up` builds that workspace in Rex and `python3 demo/setup.py down` removes it. `demo/video.py` builds the recording from screenshots.

## License

MIT. See [LICENSE](LICENSE). The names and photos of people in the game, `site/play`, are not under this license. The map data in `site/play/park.js` is from OpenStreetMap contributors, under the Open Database License.

This project is not affiliated with Anthropic or Superlogical.
