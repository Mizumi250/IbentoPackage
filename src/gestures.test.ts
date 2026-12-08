import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { onContext, onDoubleTap, onLongPress, onPinch, onPullToRefresh, onSwipe, type SwipeEvent } from './gestures.ts'
import { FakeElement, drag, fire, pointer } from './test-helpers.ts'

const el = (): FakeElement => new FakeElement()

test('swipe: four directions with distance, velocity and pointer type', () => {
  const target = el()
  const seen: SwipeEvent[] = []
  onSwipe(target as never, s => seen.push(s))
  drag(target, 200, 200, 100, 205)
  drag(target, 100, 200, 200, 195)
  drag(target, 200, 300, 205, 200)
  drag(target, 200, 200, 195, 300)
  assert.deepEqual(seen.map(s => s.direction), ['left', 'right', 'up', 'down'])
  assert.equal(seen[0]?.distance, 100)
  assert.equal(seen[0]?.pointerType, 'touch')
  assert.ok((seen[0]?.velocity ?? 0) > 0.9)
})

test('swipe: too short, too slow, too diagonal and a second finger are not swipes', () => {
  const target = el()
  let calls = 0
  onSwipe(target as never, () => { calls++ })
  drag(target, 100, 100, 120, 100)                       // 20 px
  drag(target, 100, 100, 250, 100, 2000)                 // 2 s
  drag(target, 100, 100, 200, 190)                       // diagonal
  pointer(target, 'pointerdown', { id: 1, x: 100, y: 100, t: 1000 })
  pointer(target, 'pointerdown', { id: 2, x: 120, y: 100, t: 1010 })
  pointer(target, 'pointerup', { id: 1, x: 250, y: 100, t: 1100 })
  assert.equal(calls, 0)
  drag(target, 100, 100, 250, 100)                       // control: a plain swipe still works
  assert.equal(calls, 1)
})

test('swipe: directions filter, pointer types, touch-action lock and restore, cleanup', () => {
  const target = el()
  target.style.touchAction = 'auto'
  const seen: string[] = []
  const off = onSwipe(target as never, s => seen.push(s.direction), { directions: ['left', 'right'], pointerTypes: ['touch'] })
  assert.equal(target.style.touchAction, 'pan-y')
  drag(target, 100, 100, 100, 250)                       // down: filtered out
  drag(target, 100, 100, 250, 100, 100, 'mouse')         // mouse: not allowed
  drag(target, 100, 100, 250, 100)
  assert.deepEqual(seen, ['right'])
  off()
  assert.equal(target.style.touchAction, 'auto')
  drag(target, 100, 100, 250, 100)
  assert.deepEqual(seen, ['right'])
})

test('swipe: a mouse drag works by default, only with the primary button', () => {
  const target = el()
  const seen: string[] = []
  onSwipe(target as never, s => seen.push(s.pointerType))
  drag(target, 100, 100, 250, 100, 100, 'mouse')
  pointer(target, 'pointerdown', { x: 100, y: 100, t: 1000, kind: 'mouse', button: 2 })
  pointer(target, 'pointerup', { x: 250, y: 100, t: 1100, kind: 'mouse', button: 2 })
  assert.deepEqual(seen, ['mouse'])
})

test('long press: fires after the delay, with haptics, and the release click is swallowed', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  Object.defineProperty(globalThis, 'navigator', { value: { vibrate: (p: unknown) => { buzz.push(p); return true } }, configurable: true })
  const buzz: unknown[] = []
  try {
    const target = el()
    const seen: Array<{ x: number; y: number }> = []
    onLongPress(target as never, p => seen.push({ x: p.x, y: p.y }), { haptic: true })
    pointer(target, 'pointerdown', { x: 30, y: 40 })
    mock.timers.tick(499)
    assert.equal(seen.length, 0)
    mock.timers.tick(1)
    assert.deepEqual(seen, [{ x: 30, y: 40 }])
    assert.deepEqual(buzz, [15])
    pointer(target, 'pointerup', { x: 30, y: 40 })
    let clicks = 0
    target.addEventListener('click', () => { clicks++ })
    fire(target, 'click')                                // swallowed in the capture phase by the first listener
    assert.equal(clicks, 0)
    fire(target, 'click')
    assert.equal(clicks, 1)
  } finally { mock.timers.reset(); Reflect.deleteProperty(globalThis, 'navigator') }
})

test('long press: moving too far, or lifting early, cancels it; a custom delay is honoured', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const target = el()
    let calls = 0
    onLongPress(target as never, () => { calls++ }, { delay: 300, moveTolerance: 10 })
    pointer(target, 'pointerdown', { x: 0, y: 0 })
    pointer(target, 'pointermove', { x: 30, y: 0 })
    mock.timers.tick(400)
    assert.equal(calls, 0)
    pointer(target, 'pointerup', { x: 30, y: 0 })
    pointer(target, 'pointerdown', { x: 0, y: 0 })
    mock.timers.tick(200)
    pointer(target, 'pointerup', { x: 0, y: 0 })
    mock.timers.tick(400)
    assert.equal(calls, 0)
    pointer(target, 'pointerdown', { x: 0, y: 0 })
    pointer(target, 'pointermove', { x: 5, y: 5 })
    mock.timers.tick(300)
    assert.equal(calls, 1)
  } finally { mock.timers.reset() }
})

test('long press: the browser menu is held back during a touch press', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const target = el()
    onLongPress(target as never, () => {})
    pointer(target, 'pointerdown', { kind: 'touch' })
    assert.equal(fire(target, 'contextmenu').defaultPrevented, true)
    pointer(target, 'pointerup', { kind: 'touch' })
    assert.equal(fire(target, 'contextmenu').defaultPrevented, false)
  } finally { mock.timers.reset() }
})

test('double tap: two quick taps in one place fire once; slow, far or dragged taps do not', () => {
  const target = el()
  let calls = 0
  onDoubleTap(target as never, () => { calls++ })
  const tap = (x: number, t: number, hold = 50): void => { pointer(target, 'pointerdown', { x, y: 0, t }); pointer(target, 'pointerup', { x, y: 0, t: t + hold }) }
  tap(100, 1000); tap(105, 1200)
  assert.equal(calls, 1)
  tap(100, 2000); tap(105, 2600)                        // too slow
  tap(100, 3000); tap(300, 3150)                        // too far
  tap(100, 4000, 400); tap(100, 4500)                   // first tap held too long
  assert.equal(calls, 1)
  tap(100, 5000); tap(100, 5100); tap(100, 5200)        // the third tap starts over
  assert.equal(calls, 2)
})

test('pinch: pointer distance becomes scale, with start, change and end phases', () => {
  const target = el()
  const seen: Array<{ phase: string; scale: number; delta: number }> = []
  onPinch(target as never, p => seen.push({ phase: p.phase, scale: Number(p.scale.toFixed(2)), delta: Number(p.delta.toFixed(2)) }))
  pointer(target, 'pointerdown', { id: 1, x: 100, y: 100 })
  pointer(target, 'pointerdown', { id: 2, x: 200, y: 100 })
  pointer(target, 'pointermove', { id: 2, x: 300, y: 100 })     // 100 -> 200 px apart
  pointer(target, 'pointermove', { id: 2, x: 400, y: 100 })     // 300 px apart
  pointer(target, 'pointerup', { id: 2, x: 400, y: 100 })
  assert.deepEqual(seen, [
    { phase: 'start', scale: 1, delta: 1 },
    { phase: 'change', scale: 2, delta: 2 },
    { phase: 'change', scale: 3, delta: 1.5 },
    { phase: 'end', scale: 3, delta: 1 },
  ])
})

test('pinch: ctrl + wheel is a pinch on desktop and keeps the page from zooming', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const target = el()
    const seen: string[] = []
    let last = 1
    onPinch(target as never, p => { seen.push(`${p.source}:${p.phase}`); last = p.scale })
    assert.equal(fire(target, 'wheel', { ctrlKey: false, deltaY: -50 }).defaultPrevented, false)
    const zoom = fire(target, 'wheel', { ctrlKey: true, deltaY: -100, clientX: 10, clientY: 10 })
    assert.equal(zoom.defaultPrevented, true)
    fire(target, 'wheel', { ctrlKey: true, deltaY: -100, clientX: 10, clientY: 10 })
    assert.ok(last > 7 && last < 7.5, `scale ${last}`)    // exp(1) twice
    mock.timers.tick(150)
    assert.deepEqual(seen, ['wheel:start', 'wheel:change', 'wheel:change', 'wheel:end'])
  } finally { mock.timers.reset() }
})

test('pull to refresh: progress while pulling from the top, refresh on release, progress held until the promise settles', async () => {
  const target = el()
  const progress: number[] = []
  let refreshed = 0
  let resolve: () => void = () => {}
  onPullToRefresh(target as never, () => { refreshed++; return new Promise<void>(r => { resolve = r }) }, { threshold: 70, onProgress: p => progress.push(Number(p.toFixed(2))) })
  pointer(target, 'pointerdown', { y: 100 })
  pointer(target, 'pointermove', { y: 135 })
  pointer(target, 'pointermove', { y: 190 })
  pointer(target, 'pointerup', { y: 190 })
  assert.equal(refreshed, 1)
  assert.deepEqual(progress, [0.5, 1, 1])
  resolve()
  await new Promise(r => setTimeout(r, 0))
  assert.deepEqual(progress, [0.5, 1, 1, 0])
})

test('pull to refresh: a short pull, a pull that starts mid-scroll, and an upward move do not refresh', () => {
  const target = el()
  let refreshed = 0
  onPullToRefresh(target as never, () => { refreshed++ }, { threshold: 70 })
  pointer(target, 'pointerdown', { y: 100 }); pointer(target, 'pointermove', { y: 130 }); pointer(target, 'pointerup', { y: 130 })
  target.scrollTop = 40
  pointer(target, 'pointerdown', { y: 100 }); pointer(target, 'pointermove', { y: 250 }); pointer(target, 'pointerup', { y: 250 })
  target.scrollTop = 0
  pointer(target, 'pointerdown', { y: 100 }); pointer(target, 'pointermove', { y: 60 }); pointer(target, 'pointerup', { y: 60 })
  assert.equal(refreshed, 0)
})

test('context action: right click on desktop and long press on touch are one handler, not two', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const target = el()
    const seen: string[] = []
    onContext(target as never, c => seen.push(c.source))
    assert.equal(fire(target, 'contextmenu', { clientX: 5, clientY: 6 }).defaultPrevented, true)
    pointer(target, 'pointerdown', { x: 1, y: 1, kind: 'touch' })
    mock.timers.tick(500)
    fire(target, 'contextmenu', { clientX: 1, clientY: 1 })     // the browser's follow-up for the same press
    pointer(target, 'pointerup', { x: 1, y: 1, kind: 'touch' })
    assert.deepEqual(seen, ['contextmenu', 'longpress'])
  } finally { mock.timers.reset() }
})
