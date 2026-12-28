#!/bin/sh
set -eu

REPO="iliyavalchanov/rex-agent"
REF="${REX_AGENT_REF:-${REX_CLAUDE_SESSIONS_REF:-}}"
MARK="rex-agent"
OLD="rex-claude-sessions"
DEST="$HOME/.local/share/rex-agent"
OLD_DEST="$HOME/.local/share/$OLD"
BIN="$HOME/.local/bin"
TARGET="$BIN/rex-agent"
ALIAS="$BIN/sessions"
WRAPPER="$BIN/rex"
CACHE="$HOME/.cache/rex-agent"
OLD_CACHE="$HOME/.cache/$OLD"
OWN="${XDG_CONFIG_HOME:-$HOME/.config}/rex-agent"
OLD_OWN="${XDG_CONFIG_HOME:-$HOME/.config}/$OLD"
CONFIG="${REX_CONFIG:-${XDG_CONFIG_HOME:-$HOME/.config}/rex/init.lua}"
LOADS="rex-agent/rex/rex-agent.lua"
OLD_LOADS="$OLD/rex/claude-sessions.lua"
ZSHRC="${ZDOTDIR:-$HOME}/.zshrc"
SHELL_LOADS="rex-agent/shell/codex.zsh"
CLAUDE_HOME="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
CODEX_SKILL="$HOME/.agents/skills/rex-agent"
BUNDLED_REX="$HOME/Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex"

say() { printf '%s\n' "$*"; }
fail() { printf 'rex-agent: %s\n' "$*" >&2; exit 1; }
off() {
  if [ "$2" = "0" ]; then : > "$CACHE/$1-off"; elif [ -n "$2" ]; then rm -f "$CACHE/$1-off"; fi
  [ -e "$CACHE/$1-off" ]
}
ours() { [ -f "$1" ] && [ ! -L "$1" ] && grep -q -e "# $MARK" -e "# $OLD" "$1" 2>/dev/null; }

[ "$(uname -s)" = "Darwin" ] || fail "this needs macOS. The Rex app and the jump between tabs are Mac only."

REX=""
if [ -n "${REX_BIN_DIR:-}" ] && [ -x "$REX_BIN_DIR/rex" ]; then
  REX="$REX_BIN_DIR/rex"
elif command -v rex >/dev/null 2>&1; then
  REX="$(command -v rex)"
elif [ -x "$BUNDLED_REX" ]; then
  REX="$BUNDLED_REX"
fi
[ -n "$REX" ] || fail "Rex was not found. Install it from https://rex.superlogical.com, open it once, then run this again in a Rex pane."

new_enough='import sys; sys.exit(sys.version_info < (3, 8))'
PY=""
if xcode-select -p >/dev/null 2>&1 && /usr/bin/python3 -c "$new_enough" 2>/dev/null; then
  PY="/usr/bin/python3"
elif command -v python3 >/dev/null 2>&1 && python3 -c "$new_enough" 2>/dev/null; then
  PY="$(command -v python3)"
fi
[ -n "$PY" ] || fail "Python 3.8 or newer was not found. Run 'xcode-select --install', then run this again."

SRC=""
case "$0" in
  *install.sh)
    here="$(cd "$(dirname "$0")" && pwd)"
    if [ -f "$here/bin/rex-agent" ]; then SRC="$here"; fi
    ;;
esac
if [ -z "$SRC" ]; then
  TMP="$(mktemp -d)"
  trap 'rm -rf "$TMP"' EXIT
  if [ -z "$REF" ]; then
    LATEST="$(curl -fsSI -o /dev/null -w '%{redirect_url}' "https://github.com/$REPO/releases/latest")" \
      || fail "could not reach https://github.com/$REPO"
    case "$LATEST" in
      */releases/tag/*) REF="${LATEST##*/}" ;;
      *) REF="main" ;;
    esac
  fi
  curl -fsSL -o "$TMP/src.tar.gz" "https://github.com/$REPO/archive/$REF.tar.gz" \
    || fail "could not download https://github.com/$REPO"
  mkdir "$TMP/src"
  tar -xzf "$TMP/src.tar.gz" -C "$TMP/src" --strip-components 1
  SRC="$TMP/src"
fi

mkdir -p "$DEST" "$BIN"
if [ -d "$OLD_CACHE" ] && [ ! -e "$CACHE" ]; then
  mv "$OLD_CACHE" "$CACHE"
elif [ -d "$OLD_CACHE" ]; then
  cp -Rn "$OLD_CACHE/." "$CACHE/" 2>/dev/null || true
fi
if [ -d "$OLD_OWN" ] && [ ! -e "$OWN" ]; then mv "$OLD_OWN" "$OWN"; fi
mkdir -p "$CACHE"
# Before the new files are in place, because an open list starts on them at once and can move tabs.
off sort "${REX_AGENT_SORT:-}" || true
off sleep "${REX_AGENT_SLEEP:-}" || true
STALE=""
if [ -n "${REX_BLOCK:-}" ] && [ -f "$DEST/bin/rex-agent" ] && ! grep -qs "def replaced" "$DEST/bin/rex-agent" "$DEST/bin/rex_agent.py"; then STALE=1; fi
if [ "$SRC" != "$DEST" ]; then
  for part in bin rex shell skill sounds; do
    rm -rf "${DEST:?}/$part.new"
    cp -R "$SRC/$part" "$DEST/$part.new"
    rm -rf "${DEST:?}/$part"
    mv "$DEST/$part.new" "$DEST/$part"
  done
  cp "$SRC/install.sh" "$SRC/uninstall.sh" "$SRC/README.md" "$SRC/LICENSE" "$DEST/"
fi
chmod +x "$DEST/bin/rex-agent" "$DEST/install.sh" "$DEST/uninstall.sh"

wrap() {
  cat > "$1" <<EOF
#!/bin/sh
# $MARK
exec "$PY" "$DEST/bin/rex-agent" "\$@"
EOF
  chmod +x "$1"
}

if [ -L "$TARGET" ] || { [ -e "$TARGET" ] && ! ours "$TARGET"; }; then
  mv -f "$TARGET" "$TARGET.before-$MARK"
  say "Kept your old $TARGET as $TARGET.before-$MARK"
fi
wrap "$TARGET"
if [ -n "$STALE" ]; then "$TARGET" undock >/dev/null 2>&1 || true; fi

SECOND=""
if ours "$ALIAS" || { [ ! -e "$ALIAS" ] && [ ! -L "$ALIAS" ]; }; then
  wrap "$ALIAS"
  SECOND="$ALIAS"
else
  say "Left $ALIAS alone, because it is not from rex-agent. Use 'rex-agent' for every command."
fi

UI=""
if off wrapper "${REX_AGENT_WRAPPER:-}"; then
  if ours "$WRAPPER"; then rm -f "$WRAPPER"; fi
elif ours "$WRAPPER" || { [ ! -e "$WRAPPER" ] && [ ! -L "$WRAPPER" ]; }; then
  cp "$DEST/bin/rex" "$WRAPPER.tmp-$MARK"
  chmod +x "$WRAPPER.tmp-$MARK"
  mv -f "$WRAPPER.tmp-$MARK" "$WRAPPER"
  UI="$WRAPPER"
else
  say "Left $WRAPPER alone, because it is not from rex-agent. Use 'rex-agent ui' in place of 'rex ui'."
fi

MOVED=""
if [ -d "$OLD_DEST" ]; then
  MOVED=1
  "$TARGET" undock >/dev/null 2>&1 || true
fi
rm -rf "$OLD_DEST" "$OLD_CACHE" "$CLAUDE_HOME/skills/$OLD"
rm -f "$CACHE/chat.jsonl" "$CACHE/chat.json" "$CACHE/chat-run.json" "$CACHE/chat-run.json.lock"

mkdir -p "$(dirname "$CONFIG")"
if [ ! -f "$CONFIG" ] || ! grep -qF "$LOADS" "$CONFIG" || grep -qF "$OLD_LOADS" "$CONFIG"; then
  if [ -f "$CONFIG" ]; then
    cp "$CONFIG" "$CONFIG.before-$MARK"
    grep -vF "$OLD_LOADS" "$CONFIG" > "$CONFIG.tmp-$MARK" || true
    cat "$CONFIG.tmp-$MARK" > "$CONFIG"
    rm -f "$CONFIG.tmp-$MARK"
  fi
  if ! grep -qF "$LOADS" "$CONFIG" 2>/dev/null; then
    printf '\npcall(dofile, os.getenv("HOME") .. "/.local/share/%s") -- %s\n' "$LOADS" "$MARK" >> "$CONFIG"
  fi
fi
"$REX" config reload >/dev/null 2>&1 || say "Rex did not reload its config. Run 'rex config reload' in a Rex pane."

SKILL=""
CODEX=""
ROW=1
if off row "${REX_AGENT_ROW:-}"; then ROW=0; fi
PHONE=""
if [ "$ROW" != "0" ] && [ -d "$CODEX_HOME" ]; then
  PHONE=1
  if ! grep -qF "$SHELL_LOADS" "$ZSHRC" 2>/dev/null; then
    if [ -f "$ZSHRC" ]; then cp "$ZSHRC" "$ZSHRC.before-$MARK"; fi
    printf '\n[ -f ~/.local/share/%s ] && . ~/.local/share/%s # %s\n' "$SHELL_LOADS" "$SHELL_LOADS" "$MARK" >> "$ZSHRC"
  fi
elif grep -qF "$SHELL_LOADS" "$ZSHRC" 2>/dev/null; then
  grep -vF "$SHELL_LOADS" "$ZSHRC" > "$ZSHRC.tmp-$MARK" || true
  cat "$ZSHRC.tmp-$MARK" > "$ZSHRC"
  rm -f "$ZSHRC.tmp-$MARK"
fi
if ! off skill "${REX_AGENT_SKILL:-${REX_CLAUDE_SESSIONS_SKILL:-}}" && [ -d "$CODEX_HOME" ]; then
  CODEX="$CODEX_SKILL"
  mkdir -p "$CODEX"
  cp "$DEST/skill/SKILL.md" "$CODEX/SKILL.md"
fi
if [ -d "$CLAUDE_HOME" ] && ! off skill ""; then
  SKILL="$CLAUDE_HOME/skills/rex-agent"
  mkdir -p "$SKILL"
  cp "$DEST/skill/SKILL.md" "$SKILL/SKILL.md"
  for part in .claude-plugin hooks types; do
    rm -rf "${SKILL:?}/$part"
    if [ "$ROW" != "0" ]; then cp -R "$DEST/skill/$part" "$SKILL/$part"; fi
  done
fi

if [ "${REX_AGENT_LIMITS:-${REX_CLAUDE_SESSIONS_LIMITS:-1}}" = "0" ]; then "$TARGET" limits --off >/dev/null; fi

if [ "${REX_AGENT_SOUND:-1}" = "0" ]; then "$TARGET" sound --off >/dev/null; fi

if [ "${REX_AGENT_SPARE:-1}" = "0" ]; then "$TARGET" spare --off >/dev/null; fi

HOOK=""
if ! off hook "${REX_AGENT_HOOK:-${REX_CLAUDE_SESSIONS_HOOK:-}}"; then
  if HOOK="$("$TARGET" hook --install 2>&1)"; then
    :
  else
    HOOK=""
    say "The hooks for the ship mark, the system prompt and the activity log were not added. Run 'rex-agent hook --install' to see why."
  fi
fi

HISTORY=""
EARLIER=""
if [ "${REX_AGENT_HISTORY:-1}" = "0" ]; then "$TARGET" history --off >/dev/null; fi
if { [ -d "$CLAUDE_HOME/projects" ] || [ -d "$CODEX_HOME/sessions" ]; } && [ ! -e "$CACHE/history-off" ]; then
  say "Copying your saved conversations to ~/rex-agents..."
  EARLIER="$("$TARGET" history --sync)" || say "Some conversations were not copied. Run 'rex-agent doctor' to check."
fi
if [ ! -e "$CACHE/history-off" ]; then HISTORY=1; fi

say ""
say "rex-agent is installed."
if [ -n "$MOVED" ]; then say "It replaces rex-claude-sessions on this Mac. Your settings moved with it."; fi
say "  command   $TARGET"
if [ -n "$SECOND" ]; then say "  also      $SECOND, a second name for the same command"; fi
if [ -n "$UI" ]; then say "  rex       $UI: plain rex opens an agent that knows all your agents and conversations,"
  say "            rex ui opens the list, and every other command goes to Rex"; fi
say "  files     $DEST"
say "  Rex       one line added to $CONFIG"
if [ -n "$PHONE" ]; then say "  zsh       one line in $ZSHRC, so that codex shows the list on a phone"; fi
if [ -n "$SKILL" ]; then say "  skill     $SKILL"; fi
if [ -n "$CODEX" ]; then say "  skill     $CODEX, for Codex"; fi
if [ -n "$HISTORY" ]; then
  say "  history   $HOME/rex-agents keeps a private copy of every Claude Code and Codex conversation, on this Mac only"
  say "            rex-agent history --off stops it"
  if [ -n "$EARLIER" ]; then say "            $EARLIER"; fi
fi
if [ -n "$HOOK" ] && [ -d "$CLAUDE_HOME" ]; then say "  hooks     three entries in $CLAUDE_HOME/settings.json"; fi
if [ -n "$HOOK" ] && [ -d "$CODEX_HOME" ]; then
  say "  hooks     three entries in $CODEX_HOME/hooks.json"
  case "$HOOK" in *"trust them"*) say "            Codex asks you once to trust them, the next time that you start Codex" ;; esac
fi
say ""

if [ "${REX_AGENT_DOCK:-1}" = "0" ]; then
  :
elif [ -n "${REX_BLOCK:-}" ]; then
  "$TARGET" dock || say "The list did not open. Run 'rex-agent doctor' to see why."
  say "Click a line in the list to go to that agent. Press Cmd+J for the picker."
else
  say "Open a pane in Rex and run: rex-agent dock"
fi
case ":$PATH:" in
  *":$BIN:"*) ;;
  *) say "Note: $BIN is not on your PATH. Add it, or call $TARGET by its full path." ;;
esac
say "To remove everything: sh $DEST/uninstall.sh"
