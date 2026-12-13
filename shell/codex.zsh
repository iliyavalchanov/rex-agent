# rex-agent
# On a phone Rex shows one pane at a time, so plain `codex` prints the list of sessions there, and Codex starts under it.
if (( ! ${+aliases[codex]} && ! ${+functions[codex]} )); then
  codex() {
    if (( $# == 0 && COLUMNS < 60 )) && [[ -n $REX_BLOCK && -t 0 && -t 1 ]] && "$HOME/.local/bin/rex-agent" above 2>/dev/null; then
      command codex --no-alt-screen -c tui.show_tooltips=false
    else
      command codex "$@"
    fi
  }
fi
