#!/bin/sh
set -eu

MARK="rex-agent"
OLD="rex-claude-sessions"
DEST="$HOME/.local/share/rex-agent"
TARGET="$HOME/.local/bin/rex-agent"
ALIAS="$HOME/.local/bin/sessions"
WRAPPER="$HOME/.local/bin/rex"
CONFIG="${REX_CONFIG:-${XDG_CONFIG_HOME:-$HOME/.config}/rex/init.lua}"
LOADS="rex-agent/rex/rex-agent.lua"
OLD_LOADS="$OLD/rex/claude-sessions.lua"
ZSHRC="${ZDOTDIR:-$HOME}/.zshrc"
SHELL_LOADS="rex-agent/shell/codex.zsh"
CLAUDE_HOME="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"

say() { printf '%s\n' "$*"; }
ours() { [ -f "$1" ] && [ ! -L "$1" ] && grep -q -e "# $MARK" -e "# $OLD" "$1" 2>/dev/null; }

for command in "$TARGET" "$ALIAS"; do
  if ours "$command"; then
    "$command" hook --remove >/dev/null 2>&1 || true
    "$command" undock 2>/dev/null || true
    "$command" spare --off >/dev/null 2>&1 || true
    break
  fi
done

for command in "$TARGET" "$ALIAS" "$WRAPPER"; do
  if ours "$command"; then
    rm -f "$command"
    say "Removed $command"
  fi
done

if [ -f "$CONFIG" ] && grep -qF -e "$LOADS" -e "$OLD_LOADS" "$CONFIG"; then
  grep -vF -e "$LOADS" -e "$OLD_LOADS" "$CONFIG" > "$CONFIG.tmp-$MARK" || true
  cat "$CONFIG.tmp-$MARK" > "$CONFIG"
  rm -f "$CONFIG.tmp-$MARK"
  say "Removed the rex-agent line from $CONFIG"
fi

if grep -qF "$SHELL_LOADS" "$ZSHRC" 2>/dev/null; then
  grep -vF "$SHELL_LOADS" "$ZSHRC" > "$ZSHRC.tmp-$MARK" || true
  cat "$ZSHRC.tmp-$MARK" > "$ZSHRC"
  rm -f "$ZSHRC.tmp-$MARK"
  say "Removed the rex-agent line from $ZSHRC"
fi

rm -rf "$CLAUDE_HOME/skills/rex-agent" "$HOME/.agents/skills/rex-agent" "$CLAUDE_HOME/skills/$OLD" "$HOME/.cache/rex-agent" "$HOME/.cache/$OLD"
rm -f "${CODEX_HOME:-$HOME/.codex}/rex-agent.config.toml"

if command -v rex >/dev/null 2>&1; then
  rex config reload >/dev/null 2>&1 || true
elif [ -n "${REX_BIN_DIR:-}" ] && [ -x "$REX_BIN_DIR/rex" ]; then
  "$REX_BIN_DIR/rex" config reload >/dev/null 2>&1 || true
fi

rm -rf "$DEST" "$HOME/.local/share/$OLD"
say "rex-agent is removed."
# Version 1.37.0 moved ~/rex-sessions to ~/rex-agents, and left two links for the agents that ran there.
if [ -L "$HOME/rex-sessions" ] && [ "$(readlink "$HOME/rex-sessions")" = "$HOME/rex-agents" ]; then rm -f "$HOME/rex-sessions"; fi
OLD_KEPT="$CLAUDE_HOME/projects/$(printf %s "$(cd "$HOME" && pwd -P)/rex-sessions" | sed 's/[^A-Za-z0-9]/-/g')"
if [ -L "$OLD_KEPT" ]; then rm -f "$OLD_KEPT"; fi
for KEPT in "$HOME/rex-agents" "$HOME/rex-sessions"; do
  if [ -d "$KEPT" ]; then say "Your conversation history stays in $KEPT. Delete that folder if you do not want it."; fi
done
