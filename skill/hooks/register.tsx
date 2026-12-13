import { atom, read, update } from 'claude-code'
import type { EngineInterface, FsEntry, Register, Timer } from 'claude-code'

import type { Agent, Board } from '../types'

type Row = {
  name: string
  topic: string
  project?: string
  agent?: string
  state: string
  kind: string | null
  age: string
  age_seconds: number | null
  ship: unknown
  goal: unknown
  costly?: boolean
  merged?: boolean
  subtasks?: string[]
  pid: number
  rex: { block_id: string } | null
}

const board = atom({ plugin: 'rex-agent', key: 'board' } as const, null)
const isStarted = atom({ plugin: 'rex-agent', key: 'isStarted' } as const, false)
const picked = atom({ plugin: 'rex-agent', key: 'picked' } as const, null)
const isBeside = atom({ plugin: 'rex-agent', key: 'isBeside' } as const, false)

const EVERY_MS = 2000
const STALE_MS = 30_000
const ASK_MS = 10_000
// The list pane of a new tab opens a moment after the tab, so the session looks for it more than once.
const CLEAR_MS = [300, 1800, 5000]
const TAG = 18
const AT_REST = ['done', 'idle']
const ACTIVE = ['needs you', 'error', 'done', 'working']
const ORDER = ['needs you', 'error', 'done', 'working', 'idle', 'unknown']
const MARK: Record<string, string> = { 'needs you': '▲', error: '✖', done: '✔', working: '●', idle: '○' }
const COLOR: Record<string, string> = { 'needs you': 'warning', error: 'error', done: 'success', working: 'cyan' }
const GROUP: Record<string, string> = {
  'needs you': 'NEEDS YOU',
  error: 'FAILED',
  done: 'DONE, NOT READ YET',
  working: 'WORKING',
  idle: 'IDLE',
}

let seen = 0
let asked = 0
let drawn = ''
let timer: Timer | null = null
let projects = ''
let band = ''
let isInput = false
let isUsed = false

const clip = (text: string, width: number) => (text.length > width ? `${text.slice(0, Math.max(1, width - 1))}…` : text)
const rank = (state: string) => (ORDER.includes(state) ? ORDER.indexOf(state) : ORDER.length)
const isTagged = (state: string, view: number) => view === 2 || (view === 1 && ACTIVE.includes(state))
const isShip = (r: Row) => Boolean(r.ship) && AT_REST.includes(r.state)

// The marks after the state mark, as the list draws them: a background task that still runs, a goal.
const marksOf = (r: Row) => {
  const isWaiting = AT_REST.includes(r.state) && (r.subtasks ?? []).length > 0

  return [isWaiting ? '◉' : '', r.goal ? '◎' : ''].filter(Boolean).join(' ')
}

// The order of the list: by urgency, and the sessions of one project together where the list names projects.
const inOrder = (rows: Row[], view: number) => {
  const sorted = [...rows].sort(
    (a, b) =>
      rank(a.state) - rank(b.state) ||
      Number(!isShip(a)) - Number(!isShip(b)) ||
      (a.age_seconds ?? 1e9) - (b.age_seconds ?? 1e9),
  )
  const lead = new Map<string, number>()

  return sorted
    .map((r, n) => {
      const group = isTagged(r.state, view) ? `${r.state}|${r.project ?? ''}` : `#${n}`

      if (!lead.has(group)) {
        lead.set(group, n)
      }

      return { first: lead.get(group) ?? n, n, r }
    })
    .sort((a, b) => a.first - b.first || a.n - b.n)
    .map(one => one.r)
}

const toBoard = (rows: Row[], me: string | undefined, view: number, clock: string): Board => ({
  view,
  clock,
  agents: inOrder(rows, view).map(r => ({
    id: r.rex ? r.rex.block_id : `pid:${r.pid}`,
    block: r.rex ? r.rex.block_id : null,
    label: r.topic || r.name,
    project: r.project ?? '',
    state: r.state,
    kind: r.state === 'needs you' ? r.kind : null,
    age: r.age,
    agent: r.agent ?? 'claude',
    isShip: isShip(r),
    isMe: Boolean(r.rex && r.rex.block_id === me),
    isCostly: Boolean(r.costly),
    isMerged: Boolean(r.merged),
    marks: marksOf(r),
  })),
})

// The one project that a message names as a whole word, or none.
const named = (text: string, known: string) => {
  const words = new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9._-]+/)
      .map(word => word.replace(/^[._-]+|[._-]+$/g, '')),
  )
  const hits = known
    .split('\n')
    .map(line => line.split('\t')[0] ?? '')
    .filter(name => name !== '' && words.has(name))

  return hits.length === 1 ? (hits[0] ?? null) : null
}

async function pathOf($: EngineInterface, home: string) {
  return (await $.env.get('REX_AGENT_BIN')) || `${home}/.local/bin/rex-agent`
}

// The lists keep one file fresh. With no list open, ask the command, but seldom.
async function rowsNow($: EngineInterface, dir: string, home: string, now: number): Promise<Row[] | undefined> {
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
  const { exitCode, stdout } = await $.process.run([await pathOf($, home), '--json'], { timeoutMs: 20_000 })

  return exitCode === 0 ? (JSON.parse(stdout) as { sessions?: Row[] }).sessions : undefined
}

let last: Row[] = []

async function refresh($: EngineInterface) {
  const home = await $.env.get('HOME')

  if (!home) {
    return
  }

  const dir = `${home}/.cache/rex-agent`
  const now = await $.clock.now()
  last = (await rowsNow($, dir, home, now).catch(() => undefined)) ?? last
  const chosen = await $.fs.read(`${dir}/project-view`).catch(() => '')
  const view = chosen.trim() === 'off' ? 0 : chosen.trim() === 'all' ? 2 : 1
  const time = new Date(now)
  const clock = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`
  const next = toBoard(last, await $.env.get('REX_BLOCK'), view, clock)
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

  const { exitCode, stdout, stderr } = await $.process.run([await pathOf($, home), 'go', agent.block], {
    timeoutMs: 15_000,
  })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not go to that agent.', 120))
  }
}

async function makeIdle($: EngineInterface, agent: Agent) {
  const home = await $.env.get('HOME')

  if (!home || !agent.block) {
    return
  }

  const { exitCode, stdout, stderr } = await $.process.run([await pathOf($, home), 'idle', agent.block], {
    timeoutMs: 15_000,
  })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not make that agent idle.', 120))
  }
}

// The same three views as the g key of the list, in the same file.
async function nextView($: EngineInterface, view: number) {
  const home = await $.env.get('HOME')

  if (home) {
    await $.fs.write(`${home}/.cache/rex-agent/project-view`, ['off', '', 'all'][view] ?? '')
    await refresh($)
  }
}

// The agents that the arrows walk, or none while the list does not show or the prompt holds text.
async function walkable($: EngineInterface): Promise<Agent[]> {
  const now = await read($, board)

  if (now === null || (await read($, isStarted)) || (await read($, isBeside)) || (await $.prompt.read()).text !== '') {
    return []
  }

  return now.agents.filter(a => a.block && !a.isMe)
}

async function pickedAgent($: EngineInterface): Promise<Agent | undefined> {
  const id = await read($, picked)

  return id === null ? undefined : (await walkable($)).find(a => a.id === id)
}

async function pick($: EngineInterface, id: string | null) {
  await update($, picked, () => id)

  if (band) {
    void $.ui.scroll({ in: band, to: id === null ? 'start' : { key: id } }).catch(() => undefined)
  }
}

// After the first message the list moves out of the session, into its own pane beside it.
async function dockList($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (home && block) {
    await $.process.run([await pathOf($, home), 'dock', '--tab', block], { timeoutMs: 30_000 }).catch(() => undefined)
  }
}

// Only a session that a new tab started by itself hands its first message over. These are the projects it knows.
async function loadProjects($: EngineInterface) {
  const home = await $.env.get('HOME')

  if (!home || !(await $.env.get('REX_AGENT_NEW'))) {
    return
  }

  const { exitCode, stdout } = await $.process.run([await pathOf($, home), 'hand', '--list'], { timeoutMs: 30_000 })
  projects = exitCode === 0 ? stdout : ''
}

// The first message of a session that a new tab started names one project: a session in that project's folder
// takes the message, word for word with its pictures, and this session closes.
async function hand($: EngineInterface, name: string) {
  const home = await $.env.get('HOME')

  if (!home) {
    return
  }

  const { exitCode, stdout, stderr } = await $.process.run([await pathOf($, home), 'hand', name], { timeoutMs: 30_000 })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not hand the message over.', 120))
    await dockList($)
  }
}

// Esc in the empty input of the list goes back to the list and closes this session.
async function leaveInput($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (home && block) {
    await $.process.run([await pathOf($, home), 'ask', '--focus', block], { timeoutMs: 15_000 }).catch(() => undefined)
  }
}

// Before the first message the list shows in the session, so the list pane of this tab closes.
// The command keeps a pane that another agent uses, or the only one; the list in the session then stays hidden.
async function clearTab($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (!home || !block || (await read($, isStarted)) || (await read($, isBeside))) {
    return
  }

  const { exitCode, stdout } = await $.process.run([await pathOf($, home), 'undock', '--tab', block], {
    timeoutMs: 30_000,
  })

  if (exitCode === 0 && stdout.startsWith('Kept')) {
    await update($, isBeside, () => true)
  }

  if (await read($, isStarted)) {
    await dockList($)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const started = await next(e)

    // The input of the list: the list stands right above this session and moves it to a tab of its own.
    if (await $.env.get('REX_AGENT_INPUT')) {
      isInput = !isUsed
      await update($, isStarted, () => true)

      return started
    }

    const said = await $.session.messages({ last: 1 })

    if (!('deny' in said) && said.length > 0) {
      await update($, isStarted, () => true)

      return started
    }

    await update($, isStarted, () => false)
    await update($, isBeside, () => false)
    void loadProjects($).catch(() => undefined)
    await refresh($)
    timer = $.clock.every(EVERY_MS, () => void refresh($))

    for (const wait of CLEAR_MS) {
      $.clock.after(wait, () => void clearTab($).catch(() => undefined))
    }

    return started
  })

  // A session that ends before its first message leaves a tab without a list, so the pane comes back.
  on('session.end', async ($, e, next) => {
    if (!(await read($, isStarted)) && !(await read($, isBeside))) {
      await dockList($)
    }

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    isInput = false
    isUsed = true

    if (e.agentId === undefined && !(await read($, isStarted))) {
      timer?.cancel()
      timer = null
      await update($, isStarted, () => true)
      const project = named(e.text, projects)
      $.clock.after(1, () => void (project ? hand($, project) : dockList($)))
    }

    return next(e)
  })

  // Down at an empty prompt enters the list. Until then Up stays the history of prompts.
  on('ui.key', { component: 'Prompt', key: 'down' }, async ($, e, next) => {
    const agents = await walkable($)

    if (agents.length === 0) {
      return next(e)
    }

    const id = await read($, picked)
    const at = agents.findIndex(a => a.id === id)
    await pick($, agents[Math.min(at + 1, agents.length - 1)]?.id ?? null)

    return {}
  })

  on('ui.key', { component: 'Prompt', key: 'up' }, async ($, e, next) => {
    const agents = await walkable($)
    const id = await read($, picked)
    const at = agents.findIndex(a => a.id === id)

    if (at < 0) {
      return next(e)
    }

    await pick($, agents[at - 1]?.id ?? null)

    return {}
  })

  on('ui.key', { component: 'Prompt', key: 'return' }, async ($, e, next) => {
    const agent = await pickedAgent($)

    if (!agent) {
      return next(e)
    }

    await pick($, null)
    void go($, agent)

    return {}
  })

  on('ui.key', { component: 'Prompt', key: 'escape' }, async ($, e, next) => {
    if (isInput && (await $.prompt.read()).text === '') {
      void leaveInput($)

      return {}
    }

    if (!(await pickedAgent($))) {
      return next(e)
    }

    await pick($, null)

    return {}
  })

  on('ui.key', { component: 'Prompt', key: 'i' }, async ($, e, next) => {
    const agent = await pickedAgent($)

    if (!agent) {
      return next(e)
    }

    void makeIdle($, agent)

    return {}
  })

  on('ui.key', { component: 'Prompt', key: 'g' }, async ($, e, next) => {
    const now = await read($, board)

    if (!now || !(await pickedAgent($))) {
      return next(e)
    }

    void nextView($, (now.view + 1) % 3)

    return {}
  })

  // Text in the prompt leaves the list.
  on('prompt.edit', async ($, e, next) => {
    if ((await read($, picked)) !== null) {
      await update($, picked, () => null)
    }

    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, board)

    if (e.props.hasSurvey || now === null || now.agents.length === 0) {
      return next(e)
    }

    if ((await read($, isStarted)) || (await read($, isBeside))) {
      return next(e)
    }

    band = e.requestId
    const id = await read($, picked)
    const { Box, Button, Text } = $.ui.resolve(e)
    const columns = e.props.bodyColumns
    const ships = now.agents.filter(a => a.isShip).length
    const isMixed = new Set(now.agents.map(a => a.agent)).size > 1
    const rows = [
      <Box>
        <Text bold>Agents</Text>
        <Text dimColor>
          {' '}
          · {now.agents.length} open{ships ? ` · ${ships} to ship` : ''} · {now.clock} · {id === null ? '↓ to choose' : '↑↓ · enter go · i idle · g projects · esc'}
        </Text>
      </Box>,
    ]
    let group = ''

    now.agents.forEach((agent, n) => {
      if (agent.state !== group) {
        group = agent.state
        rows.push(
          <Text
            color={COLOR[group] ?? 'inactive'}
            bold={group === 'needs you' || group === 'error'}
            dimColor={!COLOR[group]}
          >
            {GROUP[group] ?? group.toUpperCase()}
          </Text>,
        )
      }

      const age = isMixed ? `${agent.agent} · ${agent.age}` : agent.age
      const tail = agent.kind ? `${agent.kind} · ${age}` : age
      const tag = isTagged(agent.state, now.view) && agent.project ? clip(agent.project, TAG) : ''
      const room = columns - 8 - (agent.marks ? agent.marks.length + 3 : 0) - tail.length - (agent.isCostly ? 4 : 0) - (tag ? tag.length + 3 : 0)
      const body = [
        agent.isShip ? '🚢' : <Text color={agent.isMerged ? 'merged' : COLOR[agent.state] ?? 'inactive'}>{MARK[agent.state] ?? '?'}</Text>,
        agent.marks ? ` ${agent.marks} ` : ' ',
        agent.marks ? <Text dimColor>· </Text> : '',
        tag ? `${tag} ` : '',
        tag ? <Text dimColor>· </Text> : '',
        <Text underline inverse={id === null ? agent.isMe : agent.id === id}>
          {clip(agent.label, Math.max(10, room))}
        </Text>,
        <Text dimColor>{`  ${tail}${agent.isCostly ? ' · $' : ''}`}</Text>,
      ]

      if (agent.isMe || !agent.block) {
        rows.push(
          <Text>
            <Text dimColor>{n < 9 ? `${n + 1}  ` : '   '}</Text>
            {body}
          </Text>,
        )

        return
      }

      rows.push(
        <Box>
          {n > 8 && <Text>{'   '}</Text>}
          <Button key={agent.id} plain {...(n < 9 ? { hotkey: String(n + 1) } : {})} onPress={() => go($, agent)}>
            {body}
          </Button>
        </Box>,
      )
    })

    return <Box flexDirection="column">{rows}</Box>
  })
}
