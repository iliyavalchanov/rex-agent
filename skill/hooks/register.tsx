import { atom, read, update } from 'claude-code'
import type { EngineInterface, FsEntry, Register, Timer } from 'claude-code'

import type { Agent, Board, Orchestrator } from '../types'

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
  reminder?: { at: number; note: string; due: boolean } | null
  closed?: boolean
  outside?: { app: string; link: string | null; web?: string | null }
  pid: number | string
  rex: { block_id: string } | null
}

type Pane = { block_id: string; window_id: string; pane_label: string; touch?: boolean }

const board = atom({ plugin: 'rex-agent', key: 'board' } as const, null)
const isStarted = atom({ plugin: 'rex-agent', key: 'isStarted' } as const, false)
const picked = atom({ plugin: 'rex-agent', key: 'picked' } as const, null)
// The agent outside Rex that the list asks about: open a copy, or go to the app that it runs in.
const apart = atom({ plugin: 'rex-agent', key: 'apart' } as const, null)
// The user tapped the line of the idle agents on a phone, so each one has a line of its own.
const isOpen = atom({ plugin: 'rex-agent', key: 'isOpen' } as const, false)
const isBeside = atom({ plugin: 'rex-agent', key: 'isBeside' } as const, false)

// The user moved the list to a pane at the side, so here it is one line.
const isAside = atom({ plugin: 'rex-agent', key: 'isAside' } as const, false)

// The name of the project that the user came from, when this is the new agent that offers to start there.
const there = atom({ plugin: 'rex-agent', key: 'there' } as const, null)

const EVERY_MS = 2000
const STALE_MS = 30_000
const ASK_MS = 10_000
// The list pane of a new tab opens a moment after the tab, so the session looks for it more than once.
const CLEAR_MS = [300, 1800, 5000]
const TAG = 18
const TOPIC = 12
// A phone with its keyboard open leaves about four rows, so a list this short spends them on sessions.
const TIGHT = 8
const AT_REST = ['done', 'idle']
const ACTIVE = ['reminder', 'needs you', 'error', 'done', 'working']
const ORDER = ['reminder', 'needs you', 'error', 'done', 'working', 'idle', 'unknown']
const MARK: Record<string, string> = { reminder: '◷', 'needs you': '▲', error: '✖', done: '✔', working: '●', idle: '○' }
const COLOR: Record<string, string> = { reminder: 'magenta', 'needs you': 'warning', error: 'error', done: 'success', working: 'cyan' }
// The line of the orchestrator stands under no group title, so it says its state itself. A read answer is idle, and that has no word.
const STEER = 'orchestrator'
const STEER_WORD: Record<string, string> = { working: 'working', 'needs you': 'needs you', error: 'failed', done: 'answered' }
const GROUP: Record<string, string> = {
  reminder: 'Reminders',
  'needs you': 'Needs you',
  error: 'Failed',
  done: 'Done, not read yet',
  working: 'Working',
  idle: 'Idle',
}

let seen = 0
let asked = 0
let drawn = ''
let offered: string | null = null
let timer: Timer | null = null
let band = ''
let isInput = false
// If this tab has a list pane, as the lists last said, and if the pane at the side was there since it opened.
let hasPane: boolean | undefined
let wasAside = false
// A phone or a tablet shows this session, so a finger takes the lines.
let isTouch = false
let isBusy = false
let isLeaving = false
let isCalling = false
let steers: Orchestrator | null = null

const clip = (text: string, width: number) => (text.length > width ? `${text.slice(0, Math.max(1, width - 1))}…` : text)
// A Chinese, Japanese or Korean character and an emoji take two cells.
const cellsOf = (text: string) => [...text].reduce((sum, c) => sum + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Emoji_Presentation}/u.test(c) ? 2 : 1), 0)
const rank = (state: string) => (ORDER.includes(state) ? ORDER.indexOf(state) : ORDER.length)
const isTagged = (state: string, view: number) => view === 2 || (view === 1 && ACTIVE.includes(state))
const isShip = (r: Row) => Boolean(r.ship) && AT_REST.includes(r.state)

// The marks after the state mark, as the list draws them: a background task that still runs, a goal, a reminder that waits.
const marksOf = (r: Row) => {
  const isWaiting = AT_REST.includes(r.state) && (r.subtasks ?? []).length > 0

  return [isWaiting ? '◉' : '', r.goal ? '◎' : '', r.reminder && !r.reminder.due ? '◷' : ''].filter(Boolean).join(' ')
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

const toBoard = (rows: Row[], orchestrator: Orchestrator | null, me: string | undefined, view: number): Board => ({
  view,
  orchestrator,
  isTouch,
  agents: inOrder(rows, view).map(r => ({
    id: r.rex ? r.rex.block_id : `pid:${r.pid}`,
    block: r.rex ? r.rex.block_id : null,
    closed: r.closed ? String(r.pid) : null,
    outside: r.outside ? { app: r.outside.app, hasLink: Boolean(r.outside.link), hasWeb: Boolean(r.outside.web) } : null,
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

    const found = JSON.parse(await $.fs.read(`${dir}/${newest.name}`)) as { rows?: Row[]; orchestrator?: Orchestrator | null; panes?: Pane[] }
    steers = found.orchestrator ?? null
    const block = await $.env.get('REX_BLOCK')
    const mine = found.panes?.find(p => p.block_id === block)
    const tab = mine?.window_id
    isTouch = mine?.touch ?? false
    hasPane = tab ? found.panes?.some(p => p.window_id === tab && p.pane_label === 'rex-agent') : undefined

    return found.rows
  }

  if (now - asked < ASK_MS) {
    return undefined
  }

  asked = now
  const { exitCode, stdout } = await $.process.run([await pathOf($, home), '--json'], { timeoutMs: 20_000 })

  if (exitCode !== 0) {
    return undefined
  }

  const found = JSON.parse(stdout) as { sessions?: Row[]; orchestrator?: Orchestrator | null }
  steers = found.orchestrator ?? null

  return found.sessions
}

let last: Row[] = []

// When the user closes the pane at the side, the list comes back here.
async function followPane($: EngineInterface) {
  if (!(await read($, isAside))) {
    wasAside = false
  } else if (hasPane) {
    wasAside = true
  } else if (wasAside && hasPane === false) {
    wasAside = false
    await update($, isAside, () => false)
  }
}

// The New agent button notes the project of the tab that the user pressed it in.
async function offerNow($: EngineInterface, dir: string) {
  const noted = await $.fs
    .read(`${dir}/new-agent.json`)
    .then(text => JSON.parse(text) as { block?: string; from?: string | null })
    .catch(() => null)
  const isMine = Boolean(noted?.block) && noted?.block === (await $.env.get('REX_BLOCK'))
  const next = isMine && noted?.from ? noted.from.split('/').filter(Boolean).pop() ?? null : null

  if (next !== offered) {
    offered = next
    await update($, there, () => next)
  }
}

async function refresh($: EngineInterface) {
  const home = await $.env.get('HOME')

  if (!home) {
    return
  }

  const dir = `${home}/.cache/rex-agent`
  const now = await $.clock.now()
  last = (await rowsNow($, dir, home, now).catch(() => undefined)) ?? last
  await followPane($)
  await offerNow($, dir)
  const chosen = await $.fs.read(`${dir}/project-view`).catch(() => '')
  const view = chosen.trim() === 'off' ? 0 : chosen.trim() === 'all' ? 2 : 1
  const next = toBoard(last, steers, await $.env.get('REX_BLOCK'), view)
  const text = JSON.stringify(next)

  if (text !== drawn) {
    drawn = text
    await update($, board, () => next)
  }
}

// The due reminder of a closed session has no pane. The command opens the session again, which can take longer.
async function go($: EngineInterface, agent: Agent) {
  const home = await $.env.get('HOME')
  const target = agent.block ?? agent.closed

  if (!home || !target) {
    return
  }

  const { exitCode, stdout, stderr } = await $.process.run([await pathOf($, home), 'go', target], {
    timeoutMs: agent.block ? 15_000 : 60_000,
  })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not go to that agent.', 120))
  }
}

// An agent outside Rex has no pane, so its line asks what to do and goes nowhere itself.
async function choose($: EngineInterface, agent: { id: string } | Agent) {
  if (!('block' in agent)) {
    return callOrchestrator($)
  }

  if (!agent.outside) {
    return go($, agent)
  }

  await update($, apart, () => agent.id)
}

async function goOutside($: EngineInterface, agent: Agent, isCopy: boolean) {
  await update($, apart, () => null)
  const home = await $.env.get('HOME')

  if (!home) {
    return
  }

  const pid = agent.id.replace('pid:', '')
  const { exitCode, stdout, stderr } = await $.process.run([await pathOf($, home), 'go', pid, ...(isCopy ? ['--copy'] : [])], {
    timeoutMs: 60_000,
  })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'It did not open.', 120))
  }
}

async function makeIdle($: EngineInterface, agent: { id: string } | Agent) {
  if (!('block' in agent)) {
    $.ui.toast('The orchestrator does not sleep. It stays open for your next request.')

    return
  }

  const home = await $.env.get('HOME')

  if (!home || !agent.block) {
    return
  }

  const { exitCode, stdout, stderr } = await $.process.run([await pathOf($, home), 'idle', agent.block], {
    timeoutMs: 40_000,
  })

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not make that agent idle.', 120))
  }
}

// This agent has no message yet. An agent of the same kind opens in the project, and this one closes.
async function startThere($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  // A second press while the first one still opens the agent must not open another one.
  if (!home || !block || isLeaving) {
    return
  }

  isLeaving = true

  const { exitCode, stdout, stderr } = await $.process
    .run([await pathOf($, home), 'start', '--there', block], { timeoutMs: 60_000 })
    .catch(() => ({ exitCode: 1, stdout: '', stderr: '' }))

  isLeaving = false

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not start in that project.', 120))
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

// The lines that the arrows walk, with the orchestrator first, or none while the list does not show or the prompt holds text.
async function walkable($: EngineInterface): Promise<({ id: string } | Agent)[]> {
  const now = await read($, board)

  if (now === null || (await read($, isStarted)) || (await read($, isBeside)) || (await read($, isAside)) || (await $.prompt.read()).text !== '') {
    return []
  }

  return [{ id: STEER }, ...now.agents.filter(a => (a.block || a.closed || a.outside) && !a.isMe)]
}

async function pickedAgent($: EngineInterface): Promise<{ id: string } | Agent | undefined> {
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
async function dockList($: EngineInterface, isEnding = false) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (home && block) {
    await $.process.run([await pathOf($, home), 'dock', '--tab', block, ...(isEnding ? ['--ending'] : [])], { timeoutMs: 30_000 }).catch(() => undefined)
  }
}

// The button beside the [-] of Claude Code: the list goes to a pane at the side, and one line stays here.
async function openAside($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (!home || !block || (await read($, isAside))) {
    return
  }

  wasAside = false
  await update($, isAside, () => true)
  const { exitCode, stderr } = await $.process
    .run([await pathOf($, home), 'dock', '--tab', block], { timeoutMs: 30_000 })
    .catch(() => ({ exitCode: 1, stderr: '' }))

  if (exitCode !== 0) {
    await update($, isAside, () => false)
    $.ui.toast(clip(stderr.trim() || 'Could not open the list at the side.', 120))
  }
}

async function closeAside($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (!home || !block) {
    return
  }

  const { exitCode, stdout, stderr } = await $.process
    .run([await pathOf($, home), 'undock', '--tab', block], { timeoutMs: 30_000 })
    .catch(() => ({ exitCode: 1, stdout: '', stderr: '' }))

  if (exitCode !== 0 || stdout.startsWith('Kept')) {
    $.ui.toast(clip((stderr || stdout).trim() || 'Could not close the list at the side.', 120))

    return
  }

  await update($, isAside, () => false)
}

// Rex goes to the orchestrator, which starts when none runs. From the orchestrator, the same command takes the user back to
// the pane that they came from: Esc at its empty prompt. It keeps running, and the list shows its state.
async function callOrchestrator($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (!home || !block || isCalling) {
    return
  }

  isCalling = true

  const { exitCode, stdout, stderr } = await $.process
    .run([await pathOf($, home), 'ask', '--focus', block], { timeoutMs: 30_000 })
    .catch(() => ({ exitCode: 1, stdout: '', stderr: '' }))

  isCalling = false

  if (exitCode !== 0) {
    $.ui.toast(clip((stderr || stdout).trim() || 'The orchestrator did not open. Try again.', 120))
  }
}

// Before the first message the list shows in the session, so the list pane of this tab closes.
// The command keeps a pane that another agent uses, or the only one; the list in the session then stays hidden.
async function clearTab($: EngineInterface) {
  const home = await $.env.get('HOME')
  const block = await $.env.get('REX_BLOCK')

  if (!home || !block || (await read($, isStarted)) || (await read($, isBeside)) || (await read($, isAside))) {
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

// The next message that the agent proposes, in the last line of its reply: "Next: close this session".
const NEXT = /(?:^|\n)[\s>*_`-]*Next:[\s*_`]+([^\n]{1,80}?)[\s*_`.]*$/
// The input takes a suggestion only after the turn has ended.
const SUGGEST_MS = [100, 1000]
let proposed: string | null = null

async function suggest($: EngineInterface, text: string) {
  if (proposed === text && !isBusy) {
    await $.prompt.suggest({ text })
  }
}

export const register: Register = on => {
  on('turn.complete', async ($, e, next) => {
    const done = await next(e)

    if (e.agentId !== undefined) {
      return done
    }

    // A turn that a background task started can end without words. The last proposal still holds then.
    if (e.isAborted || !['', 'No response requested.'].includes(e.answer.trim())) {
      proposed = e.isAborted ? null : (NEXT.exec(e.answer)?.[1] ?? null)
    }

    const text = proposed

    if (text !== null) {
      for (const wait of SUGGEST_MS) {
        $.clock.after(wait, () => void suggest($, text).catch(() => undefined))
      }
    }

    return done
  })

  // Claude Code guesses a next message too, and its guess must not take the place of the one from the agent.
  on('prompt.suggest', { origin: { kind: 'suggestion' } }, ($, e, next) => (proposed === null ? next(e) : { isShown: false }))

  on('session.start', async ($, e, next) => {
    const started = await next(e)

    // The orchestrator: the list stands beside this session in its tab, so it draws no list of its own.
    if (await $.env.get('REX_AGENT_ORCHESTRATOR')) {
      isInput = true
      isBusy = (await $.session.info()).state?.status === 'busy'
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
    await update($, isAside, () => false)
    await update($, isOpen, () => false)
    await update($, apart, () => null)
    offered = null
    await update($, there, () => null)
    await refresh($)
    timer = $.clock.every(EVERY_MS, () => void refresh($))

    for (const wait of CLEAR_MS) {
      $.clock.after(wait, () => void clearTab($).catch(() => undefined))
    }

    return started
  })

  // A session that ends before its first message leaves a tab without a list, so the pane comes back, unless the tab closes with the session.
  on('session.end', async ($, e, next) => {
    if (!(await read($, isStarted)) && !(await read($, isBeside)) && !(await read($, isAside))) {
      await dockList($, true)
    }

    return next(e)
  })

  on('session.state', ($, e, next) => {
    isBusy = e.status === 'busy'

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined && !(await read($, isStarted))) {
      timer?.cancel()
      timer = null
      await update($, isStarted, () => true)
      $.clock.after(1, () => void dockList($))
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
    void choose($, agent)

    return {}
  })

  on('ui.key', { component: 'Prompt', key: 'escape' }, async ($, e, next) => {
    // While a turn runs, Esc must stop that turn.
    if (isInput && !isBusy && (await $.prompt.read()).text === '') {
      void callOrchestrator($)

      return {}
    }

    if ((await read($, apart)) !== null) {
      await update($, apart, () => null)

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

  on('ui.key', { component: 'Prompt', key: 'p' }, async ($, e, next) => {
    if (!(await pickedAgent($))) {
      return next(e)
    }

    await pick($, null)
    void openAside($)

    return {}
  })

  // Text in the prompt leaves the list.
  on('prompt.edit', async ($, e, next) => {
    if ((await read($, picked)) !== null) {
      await update($, picked, () => null)
    }

    if ((await read($, apart)) !== null) {
      await update($, apart, () => null)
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
    const askedId = await read($, apart)
    const apartOne = now.agents.find(a => a.id === askedId && a.outside)

    if (apartOne?.outside) {
      const { app, hasLink, hasWeb } = apartOne.outside

      return (
        <Box flexDirection="column">
          <Text bold wrap="truncate-end">
            {apartOne.label}
          </Text>
          <Text dimColor>{`This conversation is open in ${app.startsWith('an') || app === 'VS Code' ? app : `the ${app}`}, so it has no tab in Rex.`}</Text>
          {apartOne.state === 'working' && <Text color="warning">It works on a reply now. A copy does not get the rest of that reply.</Text>}
          <Box>
            <Button key="copy" plain hotkey="1" onPress={() => goOutside($, apartOne, true)}>
              <Text underline>Open a separate copy in Rex</Text>
            </Button>
          </Box>
          <Text color="warning">
            {'   From then on these are two conversations: what you write in one never reaches the other.'}
          </Text>
          {hasLink && (
            <Box>
              <Button key="app" plain hotkey="2" onPress={() => goOutside($, apartOne, false)}>
                <Text underline>{`Go to it in the ${app}`}</Text>
              </Button>
            </Box>
          )}
          {hasLink && now.isTouch && !hasWeb && <Text dimColor>{'   It opens on your Mac, not on this device.'}</Text>}
          <Box>
            <Button key="cancel" plain onPress={() => void update($, apart, () => null)}>
              <Text dimColor>Esc back</Text>
            </Button>
          </Box>
        </Box>
      )
    }

    const ships = now.agents.filter(a => a.isShip).length
    const isMixed = new Set(now.agents.map(a => a.agent)).size > 1
    const project = await read($, there)
    // The offer is the last line of the list, with an empty line above it.
    const below = project === null ? 0 : 2
    // Two lines for each agent on a phone, while the whole list still fits.
    const fitsTall = (lines: number, groups: number) => now.isTouch && 2 * (lines + 1) + groups + 1 + Math.min(below, 1) <= e.props.maxRows
    const idle = now.agents.filter(a => a.state === 'idle')
    const groupsOf = (agents: Agent[]) => new Set(agents.map(a => a.state)).size
    // Where they do not fit on a phone, the idle agents share one line, so that the others keep their two lines.
    const canFold = now.isTouch && idle.length > 1 && idle.length < now.agents.length && !fitsTall(now.agents.length, groupsOf(now.agents))
    const isFolded = canFold && !(await read($, isOpen)) && !idle.some(a => a.id === id)
    const agents = isFolded ? now.agents.filter(a => a.state !== 'idle') : now.agents
    // The line of the idle agents has no title above it.
    const groups = groupsOf(agents)
    const lines = agents.length + (isFolded ? 1 : 0)
    const isTight = e.props.scroll.bodyRows < TIGHT && lines + groups + 2 + Math.min(below, 1) > e.props.maxRows
    const isTall = fitsTall(lines, groups)
    // An empty line above each group, while the whole list still fits.
    const isAiry = (lines + 1) * (isTall ? 2 : 1) + 2 * groups + (isFolded ? 1 : 0) + 1 + below <= e.props.maxRows
    const count = ` · ${now.agents.filter(a => !a.closed).length} open${ships ? ` · ${ships} to ship` : ''}`
    const keys = id === null ? ' · ↓ to choose' : ' · ↑↓ · enter go · i idle · g projects · p side · esc'
    const isMoved = await read($, isAside)
    const rows = [
      <Box justifyContent="space-between" width={columns}>
        <Text wrap="truncate-end">
          <Text bold>Agents</Text>
          <Text dimColor>{`${count}${isMoved ? ' · in the pane at the side' : keys}`}</Text>
        </Text>
        <Box flexShrink={0}>
          <Button key="side" plain onPress={() => (isMoved ? closeAside($) : openAside($))}>
            <Text dimColor>{isMoved ? ' [← here]' : ' [→ side]'}</Text>
          </Button>
        </Box>
      </Box>,
    ]

    if (isMoved) {
      return <Box flexDirection="column">{rows}</Box>
    }

    if (isTight && e.props.scroll.bodyRows < 4) {
      rows.pop()
    }

    // The text after the topic, the project before it, and the cells that are left for the topic.
    const partsOf = (agent: Agent, hasName: boolean) => {
      const age = hasName ? `${agent.agent} · ${agent.age}` : agent.age
      const tail = agent.kind ? `${agent.kind} · ${age}` : agent.outside ? `${agent.outside.app} · ${age}` : age
      const tag = isTagged(agent.state, now.view) && agent.project ? clip(agent.project, TAG) : ''
      const room = columns - 9 - (agent.marks ? agent.marks.length + 3 : 0) - tail.length - (agent.isCostly ? 4 : 0) - (tag ? tag.length + 3 : 0)

      return { tail, tag, room }
    }

    const isNamed = isMixed && now.agents.every(a => partsOf(a, true).room >= TOPIC)
    const one = now.orchestrator
    const isCalled = one?.state === 'needs you'
    const word = one ? STEER_WORD[one.state] : undefined
    const hue = one ? COLOR[one.state] : undefined
    const rest = one ? [isCalled ? one.kind : null, isNamed ? one.agent : null, one.age].filter(Boolean) : []

    // In a narrow pane the name and the state stay longest.
    while (rest.length > 0 && 'Orchestrator'.length + 9 + [word, ...rest].filter(Boolean).join(' · ').length > columns) {
      rest.shift()
    }

    const said = `${word && rest.length > 0 ? ' · ' : ''}${rest.join(' · ')}`
    const title = one ? 'Orchestrator' : clip('Orchestrator · ask about all your agents', Math.max(12, columns - 9))
    const space = ' '.repeat(Math.max(2, columns - 7 - title.length - (word ?? '').length - said.length))
    const steer = id === STEER ? (
      <Text color="text" backgroundColor="subtle">{`◆  ${title}${space}${word ?? ''}${said}`}</Text>
    ) : isCalled ? (
      <Text bold color="warning">{`◆  ${title}${space}${word ?? ''}${said}`}</Text>
    ) : one ? (
      [<Text color={hue ?? 'inactive'}>{'◆  '}</Text>, `${title}${space}`, word ? <Text color={hue ?? 'inactive'}>{word}</Text> : '', <Text dimColor>{said}</Text>]
    ) : (
      <Text dimColor>{`◆  ${title}${space}`}</Text>
    )

    const steerLine = (
      <Box>
        <Text>{'   '}</Text>
        <Button key={STEER} plain onPress={() => callOrchestrator($)}>
          {isTall ? (
            <Box flexDirection="column">
              <Text>{steer}</Text>
              <Text>{' '.repeat(Math.max(1, columns - 4))}</Text>
            </Box>
          ) : (
            steer
          )}
        </Button>
      </Box>
    )

    rows.push(steerLine)

    let group = ''

    agents.forEach((agent, n) => {
      if (!isTight && agent.state !== group) {
        group = agent.state

        if (isAiry) {
          rows.push(<Text> </Text>)
        }

        // A tap on the title hides the idle agents again, so a finger takes the whole line.
        const isFoldable = group === 'idle' && canFold
        const title = (
          <Text
            color={COLOR[group] ?? 'inactive'}
            bold={group === 'needs you' || group === 'error'}
            dimColor={!COLOR[group]}
          >
            {isFoldable ? (GROUP.idle ?? '').padEnd(columns - 4) : GROUP[group] ?? group}
          </Text>
        )

        rows.push(
          isFoldable ? (
            <Box>
              <Button key="fold" plain onPress={() => void update($, isOpen, () => false)}>
                {title}
              </Button>
            </Box>
          ) : (
            title
          ),
        )
      }

      let { tail, tag, room } = partsOf(agent, isNamed)

      if (tag && room < TOPIC) {
        const short = tag.length - (TOPIC - room)
        room = short >= 4 ? TOPIC : room + tag.length + 3
        tag = short >= 4 ? clip(tag, short) : ''
      }

      const isHere = id === null ? agent.isMe : agent.id === id
      const label = clip(agent.label, Math.max(4, room))
      const mark = agent.isShip ? '🚢' : `${MARK[agent.state] ?? '?'} `
      const marks = agent.marks ? ` ${agent.marks} ` : ' '
      const end = `${tail}${agent.isCostly ? ' · $' : ''}`
      // Three cells are the number and its space, two are the mark, and one stays empty at the end.
      const used = 6 + marks.length + (agent.marks ? 2 : 0) + (tag ? tag.length + 3 : 0) + cellsOf(label) + end.length
      const gap = ' '.repeat(Math.max(2, columns - used))
      const body = isHere ? (
        <Text color="text" backgroundColor="subtle">
          {`${mark}${marks}${agent.marks ? '· ' : ''}${tag ? `${tag} · ` : ''}${label}${gap}${end}`}
        </Text>
      ) : (
        [
          agent.isShip ? mark : <Text color={agent.isMerged ? 'merged' : COLOR[agent.state] ?? 'inactive'}>{mark}</Text>,
          marks,
          agent.marks ? <Text dimColor>· </Text> : '',
          tag ? `${tag} ` : '',
          tag ? <Text dimColor>· </Text> : '',
          label,
          <Text dimColor>{`${gap}${end}`}</Text>,
        ]
      )

      if (agent.isMe || !(agent.block || agent.closed || agent.outside)) {
        rows.push(
          <Text>
            <Text dimColor>{n < 9 ? `${n + 1}  ` : '   '}</Text>
            {body}
          </Text>,
        )

        if (isTall) {
          rows.push(<Text> </Text>)
        }

        return
      }

      rows.push(
        <Box>
          {n > 8 && <Text>{'   '}</Text>}
          <Button key={agent.id} plain {...(n < 9 ? { hotkey: String(n + 1) } : {})} onPress={() => choose($, agent)}>
            {isTall ? (
              <Box flexDirection="column">
                <Text>{body}</Text>
                <Text>{' '.repeat(Math.max(1, columns - 4))}</Text>
              </Box>
            ) : (
              body
            )}
          </Button>
        </Box>,
      )
    })

    if (isFolded) {
      if (isAiry) {
        rows.push(<Text> </Text>)
      }

      const wide = ' '.repeat(Math.max(1, columns - 4))

      rows.push(
        <Box>
          <Text>{'   '}</Text>
          <Button key="idle" plain onPress={() => void update($, isOpen, () => true)}>
            <Box flexDirection="column">
              <Text dimColor>{`${MARK.idle}  ${idle.length} idle`.padEnd(wide.length)}</Text>
              {isTall && <Text>{wide}</Text>}
            </Box>
          </Button>
        </Box>,
      )
    }

    if (e.props.scroll.offset > 1) {
      // The line of the orchestrator stays the first one that shows, while the agents move under it.
      rows.splice(rows.indexOf(steerLine), 1)
      rows.splice(e.props.scroll.offset, 0, steerLine)
    }

    if (project !== null) {
      const offer = (
        <Box>
          <Button key="there" plain hotkey="0" onPress={() => startThere($)}>
            <Text underline>{`Start in ${clip(project, 30)} instead`}</Text>
          </Button>
        </Box>
      )

      if (isTall) {
        // The second line of the last agent is the empty line.
        rows.push(offer)
      } else if (rows.length < e.props.maxRows) {
        rows.push(...(rows.length + below <= e.props.maxRows ? [<Text> </Text>] : []), offer)
      } else {
        // Claude Code shows a part of a list that is too long. The offer is the last line of that part, and moves with it.
        rows.splice(Math.max(0, e.props.scroll.offset + e.props.scroll.bodyRows - 1), 0, offer)
      }
    }

    return <Box flexDirection="column">{rows}</Box>
  })
}
