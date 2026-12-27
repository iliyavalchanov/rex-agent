export type Agent = {
  id: string
  block: string | null
  closed: string | null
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

export type Board = { agents: Agent[]; view: number; isTouch: boolean }

declare module 'claude-code' {
  interface PluginState {
    'rex-agent': { board: Board | null; isStarted: boolean; isBeside: boolean; isOpen: boolean; isAside: boolean; picked: string | null; there: string | null }
  }
}
