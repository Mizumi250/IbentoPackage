import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { debounce, delegate, haptic, isTouchDevice, listen, supportsHaptics, throttle } from './listen.ts'
import { FakeElement, fire } from './test-helpers.ts'

test('listen: returns an undo function, honours once, and removes the listener', () => {
  const el = new FakeElement()
  let calls = 0
  const off = listen(el, 'ping', () => { calls++ })
  fire(el, 'ping')
  off()
  fire(el, 'ping')
  assert.equal(calls, 1)
  let onceCalls = 0
  listen(el, 'pong', () => { onceCalls++ }, { once: true })
  fire(el, 'pong')
  fire(el, 'pong')
  assert.equal(onceCalls, 1)
})

test('listen: an AbortSignal removes it, and an already aborted signal never adds it', () => {
  const el = new FakeElement()
  const ctl = new AbortController()
  let calls = 0
  listen(el, 'ping', () => { calls++ }, { signal: ctl.signal })
  fire(el, 'ping')
  ctl.abort()
  fire(el, 'ping')
  assert.equal(calls, 1)
  const aborted = new AbortController()
  aborted.abort()
  listen(el, 'ping', () => { calls++ }, { signal: aborted.signal })
  fire(el, 'ping')
  assert.equal(calls, 1)
})

test('listen: scroll, wheel and touch listeners are passive unless told otherwise', () => {
  const seen: Array<boolean | undefined> = []
  const el = new FakeElement()
  const add = el.addEventListener.bind(el)
  el.addEventListener = ((type: string, handler: EventListener, opts?: AddEventListenerOptions) => { seen.push(opts?.passive); add(type, handler, opts) }) as typeof el.addEventListener
  listen(el, 'wheel', () => {})
  listen(el, 'touchstart', () => {})
  listen(el, 'wheel', () => {}, { passive: false })
  listen(el, 'click', () => {})
  assert.deepEqual(seen, [true, true, false, undefined])
})

test('delegate: only events from elements that match the selector reach the handler', () => {
  const root = new FakeElement() as FakeElement & { contains(n: unknown): boolean }
  const button = { closest: (sel: string) => (sel === '.btn' ? button : null) }
  const other = { closest: () => null }
  root.contains = (n: unknown) => n === button
  const matched: unknown[] = []
  delegate(root as never, '.btn', 'click', (_e, match) => { matched.push(match) })
  fire(root, 'click', { target: button })
  fire(root, 'click', { target: other })
  assert.deepEqual(matched, [button])
})

test('debounce: waits for quiet, leading fires first, cancel and flush', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const seen: number[] = []
    const d = debounce((n: number) => seen.push(n), 100)
    d(1); d(2); d(3)
    mock.timers.tick(99)
    assert.deepEqual(seen, [])
    mock.timers.tick(1)
    assert.deepEqual(seen, [3])
    const lead: number[] = []
    const l = debounce((n: number) => lead.push(n), 100, { leading: true })
    l(1); l(2)
    assert.deepEqual(lead, [1])
    mock.timers.tick(100)
    assert.deepEqual(lead, [1, 2])
    const c: number[] = []
    const cancelled = debounce((n: number) => c.push(n), 100)
    cancelled(1); cancelled.cancel(); mock.timers.tick(200)
    assert.deepEqual(c, [])
    cancelled(2); cancelled.flush()
    assert.deepEqual(c, [2])
  } finally { mock.timers.reset() }
})

test('throttle: first call now, the last call after the wait', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const seen: number[] = []
    const t = throttle((n: number) => seen.push(n), 100)
    t(1); t(2); t(3)
    assert.deepEqual(seen, [1])
    mock.timers.tick(100)
    assert.deepEqual(seen, [1, 3])
    mock.timers.tick(100)
    t(4)
    assert.deepEqual(seen, [1, 3, 4])
    const noLead: number[] = []
    const n = throttle((v: number) => noLead.push(v), 100, { leading: false })
    n(1)
    assert.deepEqual(noLead, [])
    mock.timers.tick(100)
    assert.deepEqual(noLead, [1])
  } finally { mock.timers.reset() }
})

test('haptic and the device checks degrade quietly without a vibration motor', () => {
  assert.equal(supportsHaptics(), false)
  assert.equal(haptic(), false)
  assert.equal(isTouchDevice(), false)
  const calls: unknown[] = []
  Object.defineProperty(globalThis, 'navigator', { value: { vibrate: (p: unknown) => { calls.push(p); return true }, maxTouchPoints: 5 }, configurable: true })
  try {
    assert.equal(supportsHaptics(), true)
    assert.equal(haptic([10, 20]), true)
    assert.deepEqual(calls, [[10, 20]])
    assert.equal(isTouchDevice(), true)
  } finally { Reflect.deleteProperty(globalThis, 'navigator') }
})
