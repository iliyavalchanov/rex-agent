# Working on rex-agent

## Claude Code and Codex are equal

Everything that rex-agent does for Claude Code, it must also do for Codex. A feature is finished only when it works in both.

- Build both sides in the same pull request: the command, the list, the input, the marks, the history, the limits, the skill, the installer and the uninstaller.
- Test both sides. `tests/fakes.py` holds the fake sessions of each agent.
- Codex has no equal for some parts of Claude Code. It cannot draw a clickable list above its prompt, for example. Then build the closest result that the user can get, such as a Rex pane above Codex. Do not skip Codex in silence.
- When no close result is possible, tell the user before you build the Claude Code side. Write the difference in `README.md`, with the reason.
- Check what Codex can do in its current version and documentation. It changes often, so do not answer from memory or from an old note.
- Codex runs a new or changed hook only after the user trusts it. Each feature that uses a Codex hook needs a result without the hook too.
- Name both agents in texts that the user sees. Write "Claude Code" alone only where the text is about Claude Code alone.

Some older features are still for Claude Code only. `README.md` names them. Do not add to that list, and shorten it when you work on one of them.

## Tests

`/usr/bin/python3 -m unittest discover -s tests`
