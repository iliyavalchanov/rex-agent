export type Agent = {
  id: string
  block: string | null
  label: string
  state: string
  kind: string | null
  age: string
  isShip: boolean
  marks: string
}

export type Board = { agents: Agent[] }

declare module 'claude-code' {
  interface PluginState {
    'rex-agent': { board: Board | null; isIdleOpen: boolean }
  }
}
