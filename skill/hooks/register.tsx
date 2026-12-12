import { atom, read, update } from 'claude-code'
import type { EngineInterface, FsEntry, Register } from 'claude-code'

import type { Agent, Board } from '../types'

type Row = {
  name: string
  topic: string
  state: string
  kind: string | null
  age: string
  ship: unknown
  goal: unknown
  subtasks?: string[]
  pid: number
  rex: { block_id: string } | null
}

const board = atom({ plugin: 'rex-agent', key: 'board' } as const, null)
const isIdleOpen = atom({ plugin: 'rex-agent', key: 'isIdleOpen' } as const, false)

const EVERY_MS = 2000
const STALE_MS = 30_000
const ASK_MS = 10_000
const AT_REST = ['done', 'idle']
const MARK: Record<string, string> = { 'needs you': '▲', error: '✖', done: '✔', working: '●', idle: '○' }
const COLOR: Record<string, string> = { 'needs you': 'warning', error: 'error', done: 'success', working: 'cyan' }

const clip = (text: string, width: number) => (text.length > width ? `${text.slice(0, width - 1)}…` : text)

const isShip = (r: Row) => Boolean(r.ship) && AT_REST.includes(r.state)

// The marks after the state mark, as the list draws them: a background task that still runs, a goal.
const marksOf = (r: Row) => {
  const isWaiting = AT_REST.includes(r.state) && (r.subtasks ?? []).length > 0

  return [isWaiting ? '◉' : '', r.goal ? '◎' : ''].filter(Boolean).join(' ')
}

const toBoard = (rows: Row[], me: string | undefined): Board => ({
  agents: rows
    .filter(r => !(r.rex && r.rex.block_id === me))
    .map(r => ({
      id: r.rex ? r.rex.block_id : `pid:${r.pid}`,
      block: r.rex ? r.rex.block_id : null,
      label: r.topic || r.name,
      state: r.state,
      kind: r.state === 'needs you' ? r.kind : null,
      age: r.age,
      isShip: isShip(r),
      marks: marksOf(r),
    })),
})

let seen = 0
let asked = 0
let drawn = ''

// The lists keep one file fresh. With no list open, ask the command, but seldom.
async function rowsNow($: EngineInterface): Promise<Row[] | undefined> {
  const home = await $.env.get('HOME')

  if (!home) {
    return undefined
  }

  const dir = `${home}/.cache/rex-agent`
  const now = await $.clock.now()
  const files = await $.fs.list(dir).catch((): FsEntry[] => [])
  const newest = files
    .filter(f => f.kind === 'file' && /^list-[0-9a-f]+\.json$/.test(f.name))
    .sort((a, b) => b.mtimeMs - a.mtimeMs)[0]

  if (newest && now - newest.mtimeMs < STALE_MS) {
    if (newest.mtimeMs === seen) {
      return undefined
    }

    seen = newest.mtimeMs

    return (JSON.parse(await $.fs.read(`${dir}/${newest.name}`)) as { rows?: Row[] }).rows
  }

  if (now - asked < ASK_MS) {
    return undefined
  }

  asked = now
  const { exitCode, stdout } = await $.process.run([`${home}/.local/bin/rex-agent`, '--json'], { timeoutMs: 20_000 })

  return exitCode === 0 ? (JSON.parse(stdout) as { sessions?: Row[] }).sessions : undefined
}

async function refresh($: EngineInterface) {
  const rows = await rowsNow($).catch(() => undefined)

  if (!rows) {
    return
  }

  const next = toBoard(rows, await $.env.get('REX_BLOCK'))
  const text = JSON.stringify(next)

  if (text !== drawn) {
    drawn = text
    await update($, board, () => next)
  }
}

async function go($: EngineInterface, agent: Agent) {
  const home = await $.env.get('HOME')

  if (!home || !agent.block) {
    return
  }

  const { exitCode, stdout, stderr } = await $.process.run([`${home}/.local/bin/rex-agent`, 'go', agent.block], {
    timeoutMs: 15_000,
  })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not go to that agent.', 120))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)
    await refresh($)
    $.clock.every(EVERY_MS, () => void refresh($))

    return started
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, board)

    if (e.props.hasSurvey || now === null || now.agents.length === 0) {
      return next(e)
    }

    const isOpen = await read($, isIdleOpen)
    const { Box, Button, Text } = $.ui.resolve(e)
    const idle = now.agents.filter(a => a.state === 'idle')
    const shown = isOpen ? now.agents : now.agents.filter(a => a.state !== 'idle')
    const width = e.props.bodyColumns < 90 ? 24 : 36

    return (
      <Box flexDirection="row" flexWrap="wrap" columnGap={3}>
        <Text bold>Agents</Text>
        {shown.map((agent, n) => {
          const body = [
            agent.isShip ? '🚢' : <Text color={COLOR[agent.state] ?? 'inactive'}>{MARK[agent.state] ?? '?'}</Text>,
            `${agent.marks ? ` ${agent.marks}` : ''} ${clip(agent.label, width)} `,
            <Text dimColor>{agent.kind ? `${agent.kind} · ${agent.age}` : agent.age}</Text>,
          ]

          if (!agent.block) {
            return <Text>{body}</Text>
          }

          return (
            <Button key={agent.id} plain {...(n < 9 ? { hotkey: String(n + 1) } : {})} onPress={() => go($, agent)}>
              {body}
            </Button>
          )
        })}
        {idle.length > 0 && (
          <Button key="idle" plain onPress={() => update($, isIdleOpen, is => !is)}>
            <Text dimColor>{isOpen ? '○ hide idle' : `○ ${idle.length} idle`}</Text>
          </Button>
        )}
      </Box>
    )
  })
}
