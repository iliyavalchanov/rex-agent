import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const BAND = {
  plugin: 'rex-agent',
  component: 'AbovePrompt',
  requestId: 'band',
  surface: 'terminal',
  props: {
    hasSurvey: false,
    isCollapsed: false,
    isWorking: false,
    maxRows: 30,
    bodyColumns: 100,
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

const ROW = {
  name: 'cart',
  topic: 'the cart',
  state: 'done',
  age: '2m',
  agent: 'codex',
  pid: 7,
  project: 'shop',
  rex: { block_id: 'b1' },
}

// A new agent with no message, in a pane of Rex. `note` is what the New agent button wrote for it. The command of the
// offer ends only after `held`, as it does while Rex opens the new tab.
const world = (on: On, note: object, held?: Promise<void>, row = ROW, isTouch = false, rows = [row], orchestrator: object | null = null) => {
  const runs: string[][] = []

  mock.clock(on, { now: 1_000_000 })
  on('env.get', (_, e) => ({ value: { HOME: '/home', REX_BLOCK: 'b9' }[e.name] }))
  on('fs.list', () => ({ value: isTouch ? [{ name: 'list-a1.json', kind: 'file' as const, size: 1, mtimeMs: 999_000 }] : [] }))
  on('fs.read', (_, e) => ({
    value: e.path.endsWith('/new-agent.json')
      ? JSON.stringify(note)
      : e.path.endsWith('/list-a1.json')
        ? JSON.stringify({ rows, orchestrator, panes: [{ block_id: 'b9', window_id: 'w9', pane_label: '', touch: true }] })
        : '',
  }))
  on('process.run', async (_, e) => {
    runs.push([...e.argv])

    if (e.argv[2] === '--there') {
      await held
    }

    const stdout = e.argv[1] === '--json' ? JSON.stringify({ sessions: rows, orchestrator }) : ''

    return { value: { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('session.messages', () => ({ value: [] }))

  return runs
}

test('a new agent offers the project that the user came from, and the button starts there', async ($, on) => {
  const runs = world(on, { block: 'b9', from: '/code/shop' })

  await $.session.start({ cwd: '/home/rex-agents', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(BAND)
  const offer = await ui.find({ type: 'Text', text: /Start in/ })

  expect(offer?.text).toBe('Start in shop instead')
  await ui.press({ key: 'there' })
  expect(runs.at(-1)).toEqual(['/home/.local/bin/rex-agent', 'start', '--there', 'b9'])
  await ui.unmount()
})

test('an agent that the button did not open offers nothing', async ($, on) => {
  world(on, { block: 'b2', from: '/code/shop' })

  await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(BAND)

  expect((await ui.find({ type: 'Text', text: /Agents/ }))?.text).toContain('Agents')
  expect(await ui.find({ type: 'Text', text: /Start in/ })).toBeUndefined()
  await ui.unmount()
})

test('a second press while the first one still works starts nothing', async ($, on) => {
  let finish = () => {}
  const held = new Promise<void>((resolve) => {
    finish = resolve
  })
  const runs = world(on, { block: 'b9', from: '/code/shop' }, held)
  const starts = () => runs.filter((argv) => argv[2] === '--there').length

  await $.session.start({ cwd: '/home/rex-agents', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(BAND)
  const first = ui.press({ key: 'there' })

  await ui.press({ key: 'there' })
  expect(starts()).toBe(1)
  finish()
  await first
  // When the command ended and the agent is still there, the button works again.
  await ui.press({ key: 'there' })
  expect(starts()).toBe(2)
  await ui.unmount()
})

test('the list has a title for each group and the age at the right edge', async ($, on) => {
  world(on, { block: 'b2', from: '/code/shop' })

  await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(BAND)

  expect((await ui.find({ type: 'Text', text: /^Done/ }))?.text).toBe('Done, not read yet')
  // Three cells of the line are the number and its space, and one stays empty at the end.
  expect((await ui.find({ type: 'Button', text: /the cart/ }))?.text).toMatch(/^✔ +shop · the cart {2,}2m$/)
  expect((await ui.find({ type: 'Button', text: /the cart/ }))?.text.length).toBe(96)
  await ui.unmount()
})

test('a topic that is cut keeps the age at the same edge', async ($, on) => {
  world(on, { block: 'b2', from: '/code/shop' }, undefined, { ...ROW, topic: 'a long topic '.repeat(12) })

  await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(BAND)

  expect((await ui.find({ type: 'Button', text: /a long topic/ }))?.text.length).toBe(96)
  await ui.unmount()
})

test('on a phone an agent has two lines, and a press on them goes to it', async ($, on) => {
  const runs = world(on, { block: 'b2', from: '/code/shop' }, undefined, ROW, true)

  await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns: 48 } })
  const line = await ui.find({ type: 'Button', text: /the cart/ })

  expect(JSON.stringify(line)).toContain(`"${' '.repeat(44)}"`)
  await ui.press({ key: 'b1' })
  expect(runs.at(-1)).toEqual(['/home/.local/bin/rex-agent', 'go', 'b1'])
  await ui.unmount()
})

// Eight agents that work, in one group: eleven lines with the title of the list, the orchestrator and the title of the group.
const EIGHT = Array.from({ length: 8 }, (_, n) => ({ ...ROW, topic: `task ${n + 1}`, state: 'working', pid: n, rex: { block_id: `b${n + 20}` } }))

for (const { name, maxRows, bodyRows, offset, isTouch, end } of [
  { name: 'with room, below an empty line', maxRows: 30, bodyRows: 30, offset: 0, isTouch: false, end: ['task 8', '', 'OFFER'] },
  { name: 'in the last line that is free', maxRows: 12, bodyRows: 11, offset: 0, isTouch: false, end: ['task 7', 'task 8', 'OFFER'] },
  { name: 'on a phone, below the second line of the last agent', maxRows: 30, bodyRows: 30, offset: 0, isTouch: true, end: ['task 7', 'task 8', 'OFFER'] },
  { name: 'in a list that is cut, as the last line that shows', maxRows: 11, bodyRows: 10, offset: 0, isTouch: false, end: ['task 5', 'task 6', 'OFFER'] },
  { name: 'in a list that is cut and scrolled', maxRows: 11, bodyRows: 10, offset: 2, isTouch: false, end: ['task 7', 'task 8', 'OFFER'] },
  { name: 'on a phone with its keyboard open', maxRows: 4, bodyRows: 3, offset: 0, isTouch: true, end: ['STEER', 'task 1', 'OFFER'] },
]) {
  test(`the offer stands at the bottom: ${name}`, async ($, on) => {
    world(on, { block: 'b9', from: '/code/shop' }, undefined, ROW, isTouch, EIGHT)

    await $.session.start({ cwd: '/home/rex-agents', surface: 'terminal', isInteractive: true })

    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, maxRows, scroll: { offset, bodyRows } } })
    const { children } = (await ui.drawn()) as unknown as { children: unknown[] }
    const lines = children.map(line => {
      const text = JSON.stringify(line)

      return text.includes('Start in shop instead') ? 'OFFER' : text.includes('Orchestrator') ? 'STEER' : text.match(/task \d/)?.[0] ?? ''
    })
    const last = maxRows > bodyRows && lines.length > maxRows ? offset + bodyRows : lines.length

    expect(lines.slice(last - 3, last)).toEqual(end)
    expect(lines.filter(line => line === 'OFFER')).toHaveLength(1)
    expect(lines.filter(line => line.startsWith('task'))).toHaveLength(8)
    await ui.unmount()
  })
}

// Three agents that work and eight that rest: too many for two lines each in the 18 lines that a phone leaves.
const MANY = Array.from({ length: 11 }, (_, n) => ({ ...ROW, topic: `task ${n + 1}`, state: n < 3 ? 'working' : 'idle', pid: n, rex: { block_id: `b${n + 20}` } }))
const PHONE = { ...BAND, props: { ...BAND.props, bodyColumns: 48, maxRows: 18, scroll: { offset: 0, bodyRows: 18 } } }

test('on a phone the idle agents share one line, and a tap shows and hides them', async ($, on) => {
  world(on, { block: 'b9', from: null }, undefined, ROW, true, MANY)

  await $.session.start({ cwd: '/home/rex-agents', surface: 'terminal', isInteractive: true })

  const ui = await $.ui.mount(PHONE)
  const tasks = async () => new Set(JSON.stringify(await ui.drawn()).match(/task \d+/g)).size

  expect(await tasks()).toBe(3)
  expect(JSON.stringify(await ui.find({ type: 'Button', text: /task 1/ }))).toContain(`"${' '.repeat(44)}"`)
  expect((await ui.find({ type: 'Button', text: /8 idle/ }))?.text.trim()).toContain('○  8 idle')
  await ui.press({ key: 'idle' })
  expect(await tasks()).toBe(11)
  expect(await ui.find({ type: 'Button', text: /8 idle/ })).toBeUndefined()
  expect((await ui.find({ type: 'Button', text: /^Idle/ }))?.text.length).toBe(44)
  await ui.press({ key: 'fold' })
  expect(await tasks()).toBe(3)
  await ui.unmount()
})

for (const { name, isTouch, rows, maxRows } of [
  { name: 'on the Mac', isTouch: false, rows: MANY, maxRows: 18 },
  { name: 'on a phone with room for two lines each', isTouch: true, rows: MANY, maxRows: 30 },
  { name: 'when every agent is idle', isTouch: true, rows: MANY.slice(3), maxRows: 10 },
]) {
  test(`the idle agents keep their lines: ${name}`, async ($, on) => {
    world(on, { block: 'b9', from: null }, undefined, ROW, isTouch, rows)

    await $.session.start({ cwd: '/home/rex-agents', surface: 'terminal', isInteractive: true })

    const ui = await $.ui.mount({ ...PHONE, props: { ...PHONE.props, maxRows } })

    expect(new Set(JSON.stringify(await ui.drawn()).match(/task \d+/g)).size).toBe(rows.length)
    await ui.unmount()
  })
}

const APP = { ...ROW, name: 'nap', topic: '', state: 'idle', pid: 71, rex: null, outside: { app: 'Claude app', link: 'claude://code/continue?session=local_1' } }

for (const { key, argv } of [
  { key: 'copy', argv: ['go', '71', '--copy'] },
  { key: 'app', argv: ['go', '71'] },
]) {
  test(`a conversation in the Claude app asks first, and the answer runs: ${key}`, async ($, on) => {
    const runs = world(on, { block: 'b2', from: null }, undefined, ROW, false, [ROW, APP as unknown as typeof ROW])

    await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

    const ui = await $.ui.mount(BAND)

    expect((await ui.find({ type: 'Button', text: /nap/ }))?.text).toMatch(/Claude app · 2m/)
    await ui.press({ key: 'pid:71' })
    expect(runs.some(run => run[1] === 'go')).toBe(false)
    expect(JSON.stringify(await ui.drawn())).toContain('these are two conversations')
    await ui.press({ key })
    expect(runs.at(-1)).toEqual(['/home/.local/bin/rex-agent', ...argv])
    expect(await ui.find({ type: 'Button', text: /nap/ })).toBeTruthy()
    await ui.unmount()
  })
}

for (const { web, isTold } of [
  { web: 'https://claude.ai/code/session_1', isTold: false },
  { web: null, isTold: true },
]) {
  test(`on a phone the question says when the app opens on the Mac: ${isTold}`, async ($, on) => {
    const app = { ...APP, outside: { ...APP.outside, web } }
    world(on, { block: 'b2', from: null }, undefined, ROW, true, [ROW, app as unknown as typeof ROW])

    await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

    const ui = await $.ui.mount(BAND)

    await ui.press({ key: 'pid:71' })
    expect(JSON.stringify(await ui.drawn()).includes('on your Mac')).toBe(isTold)
    await ui.unmount()
  })
}

test('the last line of a reply is the suggestion in the input', async ($, on) => {
  const clock = mock.clock(on, { now: 1_000_000 })
  const shown: string[] = []

  on('prompt.suggest', (_, e) => {
    shown.push(e.text)

    return { isShown: true }
  })
  on('turn.complete', (_, e) => ({ text: e.answer }))

  const end = async (answer: string, more: object = {}) => {
    shown.length = 0
    await $.turn.complete({ answer, durationMs: 1, isAborted: false, reason: 'answer', turnId: 't', ...more })
    await clock.advance(200)

    return shown.at(-1)
  }

  expect(await end('Released.\n\nNext: close this session')).toBe('close this session')
  expect(await end('Two files are left.\n\n**Next:** `work on the leftovers`.')).toBe('work on the leftovers')
  // A background task ends a turn without words, and the proposal stays. A subagent has no say.
  expect(await end('')).toBe('work on the leftovers')
  expect(await end('Next: close this session', { agentId: 'a1' })).toBeUndefined()
  expect(await end('Next: the tests run. Then I merge.\nDone.')).toBeUndefined()
})

for (const { state, kind, text } of [
  { state: 'working', kind: null, text: /^◆ {2}Orchestrator {2,}working · 3m$/ },
  { state: 'needs you', kind: 'permission', text: /^◆ {2}Orchestrator {2,}needs you · permission · 3m$/ },
  { state: 'done', kind: null, text: /^◆ {2}Orchestrator {2,}answered · 3m$/ },
  { state: 'idle', kind: null, text: /^◆ {2}Orchestrator {2,}3m$/ },
  { state: null, kind: null, text: /^◆ {2}Orchestrator · ask about all your agents +$/ },
]) {
  test(`the orchestrator is the first line, and a press goes to it: ${state}`, async ($, on) => {
    const one = state === null ? null : { state, kind, age: '3m', agent: 'claude' }
    const runs = world(on, { block: 'b2', from: null }, undefined, ROW, false, [ROW], one)

    await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

    const ui = await $.ui.mount(BAND)
    const line = await ui.find({ type: 'Button', text: /Orchestrator/ })
    const { children } = (await ui.drawn()) as unknown as { children: unknown[] }

    expect(line?.text).toMatch(text)
    expect(line?.text.length).toBe(96)
    expect(JSON.stringify(children[1])).toContain('Orchestrator')
    expect(JSON.stringify(children[0])).toContain('1 open')
    await ui.press({ key: 'orchestrator' })
    expect(runs.at(-1)).toEqual(['/home/.local/bin/rex-agent', 'ask', '--focus', 'b9'])
    await ui.unmount()
  })
}

test('the orchestrator keeps its name in a narrow pane, and stays first when the list moves', async ($, on) => {
  world(on, { block: 'b2', from: null }, undefined, ROW, true, EIGHT, { state: 'needs you', kind: 'permission', age: '3m', agent: 'claude' })

  await $.session.start({ cwd: '/code/shop', surface: 'terminal', isInteractive: true })

  for (const bodyColumns of [30, 38, 48]) {
    const ui = await $.ui.mount({ ...BAND, props: { ...BAND.props, bodyColumns, maxRows: 9, scroll: { offset: 4, bodyRows: 8 } } })
    const { children } = (await ui.drawn()) as unknown as { children: unknown[] }

    expect((await ui.find({ type: 'Button', text: /Orchestrator/ }))?.text.length).toBe(bodyColumns - 4)
    expect(JSON.stringify(children[4])).toContain('Orchestrator')
    expect(children.filter(line => JSON.stringify(line).includes('Orchestrator'))).toHaveLength(1)
    await ui.unmount()
  }
})
