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
const world = (on: On, note: object, held?: Promise<void>, row = ROW, isTouch = false) => {
  const runs: string[][] = []

  mock.clock(on, { now: 1_000_000 })
  on('env.get', (_, e) => ({ value: { HOME: '/home', REX_BLOCK: 'b9' }[e.name] }))
  on('fs.list', () => ({ value: isTouch ? [{ name: 'list-a1.json', kind: 'file' as const, size: 1, mtimeMs: 999_000 }] : [] }))
  on('fs.read', (_, e) => ({
    value: e.path.endsWith('/new-agent.json')
      ? JSON.stringify(note)
      : e.path.endsWith('/list-a1.json')
        ? JSON.stringify({ rows: [row], panes: [{ block_id: 'b9', window_id: 'w9', pane_label: '', touch: true }] })
        : '',
  }))
  on('process.run', async (_, e) => {
    runs.push([...e.argv])

    if (e.argv[2] === '--there') {
      await held
    }

    const stdout = e.argv[1] === '--json' ? JSON.stringify({ sessions: [row] }) : ''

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
