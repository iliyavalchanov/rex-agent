export type Agent = {
  id: string
  block: string | null
  closed: string | null
  // Where an agent without a pane runs, and if a link opens it there.
  outside: { app: string; hasLink: boolean; hasWeb: boolean } | null
  label: string
  project: string
  state: string
  kind: string | null
  age: string
  agent: string
  isShip: boolean
  isMe: boolean
  isCostly: boolean
  isMerged: boolean
  marks: string
}

// The line above all agents. It is null when no orchestrator runs.
export type Orchestrator = { state: string; kind: string | null; age: string; agent: string | null }

export type Board = { agents: Agent[]; orchestrator: Orchestrator | null; view: number; isTouch: boolean }

declare module 'claude-code' {
  interface PluginState {
    'rex-agent': { board: Board | null; isStarted: boolean; isBeside: boolean; isOpen: boolean; isAside: boolean; picked: string | null; apart: string | null; there: string | null }
  }
}
