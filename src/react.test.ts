import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'
import { drag, fire, key, pointer } from './test-helpers.ts'

// A real DOM and a real React: the hooks run inside jsdom and are driven with events.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'http://localhost/' })
const host = globalThis as Record<string, unknown>
for (const name of ['window', 'document', 'HTMLElement', 'Element', 'Node', 'MutationObserver']) host[name] = (dom.window as unknown as Record<string, unknown>)[name]
host.IS_REACT_ACT_ENVIRONMENT = true
const JsdomEvent = dom.window.Event as unknown as typeof Event

const React = await import('react')
const { createRoot } = await import('react-dom/client')
const { useSwipe, useHotkey, useFileDrop, useOutsideClick, useEvent, useDoubleTap } = await import('./react.ts')
const h = React.createElement

async function mount(element: React.ReactElement): Promise<{ unmount: () => Promise<void>; rerender: (next: React.ReactElement) => Promise<void> }> {
  const root = createRoot(dom.window.document.getElementById('root') as HTMLElement)
  await React.act(async () => { root.render(element) })
  return {
    unmount: async () => { await React.act(async () => { root.unmount() }) },
    rerender: async next => { await React.act(async () => { root.render(next) }) },
  }
}
const byId = (id: string): HTMLElement => dom.window.document.getElementById(id) as HTMLElement

test('useSwipe: reports a swipe, uses the latest handler without re-subscribing, and cleans up on unmount', async () => {
  const log: string[] = []
  function Box(props: { tag: string }) {
    const ref = React.useRef<HTMLDivElement>(null)
    useSwipe(ref, s => log.push(`${props.tag}:${s.direction}`), { threshold: 30 })
    return h('div', { id: 'box', ref })
  }
  const view = await mount(h(Box, { tag: 'one' }))
  drag(byId('box'), 100, 100, 220, 100, 100, 'touch', JsdomEvent)
  await view.rerender(h(Box, { tag: 'two' }))
  drag(byId('box'), 220, 100, 100, 100, 100, 'touch', JsdomEvent)
  await view.unmount()
  assert.deepEqual(log, ['one:right', 'two:left'])
})

test('useHotkey: fires a shortcut on the document and stops after unmount', async () => {
  const log: string[] = []
  function App() {
    useHotkey(['ctrl+k', 'g i'], (_e, combo) => log.push(combo))
    return h('div', { id: 'app' })
  }
  const view = await mount(h(App))
  const doc = dom.window.document
  key(doc, { key: 'k', ctrl: true }, 'keydown', dom.window.KeyboardEvent as unknown as typeof Event)
  key(doc, { key: 'g' }, 'keydown', JsdomEvent)
  key(doc, { key: 'i' }, 'keydown', JsdomEvent)
  await view.unmount()
  key(doc, { key: 'k', ctrl: true }, 'keydown', JsdomEvent)
  assert.deepEqual(log, ['ctrl+k', 'g i'])
})

test('useFileDrop: returns true while a file hovers, then false after the drop', async () => {
  const dropped: string[] = []
  function Zone() {
    const ref = React.useRef<HTMLDivElement>(null)
    const over = useFileDrop(ref, d => dropped.push(...d.files.map(f => f.name)), { accept: ['.txt'] })
    return h('div', { id: 'zone', ref }, over ? 'dragging' : 'idle')
  }
  const view = await mount(h(Zone))
  const files = { types: ['Files'], files: [{ name: 'a.txt', type: 'text/plain' }], dropEffect: 'none' }
  assert.equal(byId('zone').textContent, 'idle')
  await React.act(async () => { fire(byId('zone'), 'dragenter', { dataTransfer: files }, JsdomEvent) })
  assert.equal(byId('zone').textContent, 'dragging')
  await React.act(async () => { fire(byId('zone'), 'drop', { dataTransfer: files }, JsdomEvent) })
  assert.equal(byId('zone').textContent, 'idle')
  await view.unmount()
  assert.deepEqual(dropped, ['a.txt'])
})

test('useOutsideClick and useEvent and useDoubleTap work through refs', async () => {
  const log: string[] = []
  function App() {
    const panel = React.useRef<HTMLDivElement>(null)
    useOutsideClick(panel, () => log.push('outside'))
    useEvent(panel, 'click', () => log.push('click'))
    useDoubleTap(panel, () => log.push('double'))
    return h('div', null, h('div', { id: 'panel', ref: panel }), h('div', { id: 'elsewhere' }))
  }
  const view = await mount(h(App))
  fire(byId('panel'), 'pointerdown', {}, JsdomEvent)
  fire(byId('elsewhere'), 'pointerdown', {}, JsdomEvent)
  fire(byId('panel'), 'click', {}, JsdomEvent)
  pointer(byId('panel'), 'pointerdown', { x: 5, y: 5, t: 1000 }, JsdomEvent)
  pointer(byId('panel'), 'pointerup', { x: 5, y: 5, t: 1050 }, JsdomEvent)
  pointer(byId('panel'), 'pointerdown', { x: 6, y: 5, t: 1150 }, JsdomEvent)
  pointer(byId('panel'), 'pointerup', { x: 6, y: 5, t: 1200 }, JsdomEvent)
  await view.unmount()
  assert.deepEqual(log, ['outside', 'click', 'double'])
})
