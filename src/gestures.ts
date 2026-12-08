import { haptic, listen } from './listen'

export type PointerKind = 'touch' | 'pen' | 'mouse'

/** Anything you can listen on; an element's inline style is used for touch-action when it has one. */
export type GestureTarget = EventTarget & { style?: CSSStyleDeclaration; scrollTop?: number }

const kindOf = (e: PointerEvent): PointerKind => (e.pointerType === 'touch' || e.pointerType === 'pen' ? e.pointerType : 'mouse')
const stampOf = (e: Event): number => (typeof e.timeStamp === 'number' && e.timeStamp > 0 ? e.timeStamp : performance.now())
const allowed = (e: PointerEvent, types?: readonly PointerKind[]): boolean => (types === undefined || types.includes(kindOf(e))) && (e.pointerType !== 'mouse' || e.button === 0)
const distance = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by)

function pointer(target: EventTarget, type: string, handler: (event: PointerEvent) => void, signal?: AbortSignal): () => void {
  return listen(target, type, (event: Event) => handler(event as PointerEvent), { signal })
}

function lockTouchAction(target: GestureTarget, value: string): (() => void) | undefined {
  const style = target.style
  if (!style) return undefined
  const previous = style.touchAction
  style.touchAction = value
  return () => { style.touchAction = previous }
}

// After a long press the browser still sends a click on release; this swallows that one click.
function swallowNextClick(target: EventTarget): void {
  const off = listen(target, 'click', (event: Event) => {
    event.stopImmediatePropagation()
    event.preventDefault()
    off()
    clearTimeout(timer)
  }, { capture: true })
  const timer = setTimeout(off, 400)
}

// ── swipe ──────────────────────────────────────────────────────────────────────

export type SwipeDirection = 'left' | 'right' | 'up' | 'down'

export interface SwipeEvent {
  direction: SwipeDirection
  /** Distance along the swipe axis, in px. */
  distance: number
  /** px per millisecond along the swipe axis. */
  velocity: number
  /** ms from touch down to release. */
  duration: number
  deltaX: number
  deltaY: number
  pointerType: PointerKind
  event: PointerEvent
}

export interface SwipeOptions {
  /** Minimum distance in px. Default 40. */
  threshold?: number
  /** Longest swipe in ms. Default 800. */
  maxDuration?: number
  /** Slowest swipe in px/ms. Default 0.1. */
  minVelocity?: number
  /** Only report these directions. Default all four. */
  directions?: readonly SwipeDirection[]
  /** Which pointers count. Default all; use ['touch', 'pen'] to ignore mouse drags. */
  pointerTypes?: readonly PointerKind[]
  /** Set touch-action on the element so the browser leaves the swipe axis to you (restored on cleanup). Default true. */
  touchAction?: boolean
  signal?: AbortSignal
}

/** Calls handler when the pointer goes down, moves mostly in a straight line past the threshold, and is released quickly. Returns the undo function. */
export function onSwipe(target: GestureTarget, handler: (swipe: SwipeEvent) => void, options: SwipeOptions = {}): () => void {
  const threshold = options.threshold ?? 40
  const maxDuration = options.maxDuration ?? 800
  const minVelocity = options.minVelocity ?? 0.1
  const wanted = options.directions ?? (['left', 'right', 'up', 'down'] as const)
  const horizontalOnly = wanted.every(d => d === 'left' || d === 'right')
  const verticalOnly = wanted.every(d => d === 'up' || d === 'down')
  const restore = options.touchAction === false ? undefined : lockTouchAction(target, horizontalOnly ? 'pan-y' : verticalOnly ? 'pan-x' : 'none')
  let start: { id: number; x: number; y: number; t: number } | undefined

  const offs = [
    pointer(target, 'pointerdown', e => {
      if (start) { start = undefined; return }                  // a second finger: not a swipe
      if (!allowed(e, options.pointerTypes)) return
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: stampOf(e) }
    }, options.signal),
    pointer(target, 'pointerup', e => {
      if (!start || e.pointerId !== start.id) return
      const s = start
      start = undefined
      const dx = e.clientX - s.x
      const dy = e.clientY - s.y
      const duration = Math.max(stampOf(e) - s.t, 1)
      const horizontal = Math.abs(dx) >= Math.abs(dy)
      const major = horizontal ? Math.abs(dx) : Math.abs(dy)
      const minor = horizontal ? Math.abs(dy) : Math.abs(dx)
      if (major < threshold || minor > major * 0.75 || duration > maxDuration) return
      const velocity = major / duration
      if (velocity < minVelocity) return
      const direction: SwipeDirection = horizontal ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up')
      if (!wanted.includes(direction)) return
      handler({ direction, distance: major, velocity, duration, deltaX: dx, deltaY: dy, pointerType: kindOf(e), event: e })
    }, options.signal),
    pointer(target, 'pointercancel', () => { start = undefined }, options.signal),
  ]
  return () => { offs.forEach(off => off()); restore?.() }
}

// ── long press ─────────────────────────────────────────────────────────────────

export interface LongPressEvent {
  x: number
  y: number
  duration: number
  pointerType: PointerKind
  event: PointerEvent
}

export interface LongPressOptions {
  /** ms to hold. Default 500. */
  delay?: number
  /** px the pointer may wander before the press is cancelled. Default 10. */
  moveTolerance?: number
  pointerTypes?: readonly PointerKind[]
  /** Vibrate when it fires: true, a duration, or a pattern. Default off. */
  haptic?: boolean | number | readonly number[]
  /** Swallow the click the browser sends on release after a long press. Default true. */
  suppressClick?: boolean
  signal?: AbortSignal
}

/** Calls handler once the pointer has been held in place for `delay` ms. Returns the undo function. */
export function onLongPress(target: GestureTarget, handler: (press: LongPressEvent) => void, options: LongPressOptions = {}): () => void {
  const delay = options.delay ?? 500
  const tolerance = options.moveTolerance ?? 10
  const suppressClick = options.suppressClick ?? true
  let press: { id: number; x: number; y: number; kind: PointerKind; timer: ReturnType<typeof setTimeout>; fired: boolean } | undefined

  const clear = (): void => {
    if (press) clearTimeout(press.timer)
    press = undefined
  }
  const finish = (e: PointerEvent): void => {
    if (!press || e.pointerId !== press.id) return
    const fired = press.fired
    clear()
    if (fired && suppressClick) swallowNextClick(target)
  }

  const offs = [
    pointer(target, 'pointerdown', e => {
      clear()
      if (!allowed(e, options.pointerTypes)) return
      const p = {
        id: e.pointerId, x: e.clientX, y: e.clientY, kind: kindOf(e), fired: false,
        timer: setTimeout(() => {
          p.fired = true
          if (options.haptic) haptic(options.haptic === true ? 15 : (options.haptic as number | number[]))
          handler({ x: p.x, y: p.y, duration: delay, pointerType: p.kind, event: e })
        }, delay),
      }
      press = p
    }, options.signal),
    pointer(target, 'pointermove', e => {
      if (press && e.pointerId === press.id && !press.fired && distance(e.clientX, e.clientY, press.x, press.y) > tolerance) clear()
    }, options.signal),
    pointer(target, 'pointerup', finish, options.signal),
    pointer(target, 'pointercancel', finish, options.signal),
    // phones open the context menu on a long press; keep it away while a touch press is active
    listen(target, 'contextmenu', (event: Event) => { if (press && press.kind !== 'mouse') event.preventDefault() }, { signal: options.signal }),
  ]
  return () => { offs.forEach(off => off()); clear() }
}

// ── double tap ─────────────────────────────────────────────────────────────────

export interface DoubleTapEvent {
  x: number
  y: number
  pointerType: PointerKind
  event: PointerEvent
}

export interface DoubleTapOptions {
  /** Longest gap between the two taps in ms. Default 300. */
  maxDelay?: number
  /** How far apart the two taps may land, in px. Default 30. */
  maxDistance?: number
  /** Longest single tap in ms. Default 250. */
  maxTapDuration?: number
  /** How far one tap may wander, in px. Default 10. */
  moveTolerance?: number
  pointerTypes?: readonly PointerKind[]
  signal?: AbortSignal
}

/** Calls handler on two quick taps (or clicks) in nearly the same place. Returns the undo function. */
export function onDoubleTap(target: GestureTarget, handler: (tap: DoubleTapEvent) => void, options: DoubleTapOptions = {}): () => void {
  const maxDelay = options.maxDelay ?? 300
  const maxDistance = options.maxDistance ?? 30
  const maxTapDuration = options.maxTapDuration ?? 250
  const tolerance = options.moveTolerance ?? 10
  let down: { id: number; x: number; y: number; t: number } | undefined
  let last: { x: number; y: number; t: number } | undefined

  const offs = [
    pointer(target, 'pointerdown', e => {
      if (!allowed(e, options.pointerTypes)) return
      down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: stampOf(e) }
    }, options.signal),
    pointer(target, 'pointerup', e => {
      if (!down || e.pointerId !== down.id) return
      const d = down
      down = undefined
      const t = stampOf(e)
      if (t - d.t > maxTapDuration || distance(e.clientX, e.clientY, d.x, d.y) > tolerance) { last = undefined; return }
      if (last && t - last.t <= maxDelay && distance(e.clientX, e.clientY, last.x, last.y) <= maxDistance) {
        last = undefined
        handler({ x: e.clientX, y: e.clientY, pointerType: kindOf(e), event: e })
      } else {
        last = { x: e.clientX, y: e.clientY, t }
      }
    }, options.signal),
    pointer(target, 'pointercancel', () => { down = undefined }, options.signal),
  ]
  return () => offs.forEach(off => off())
}

// ── pinch ──────────────────────────────────────────────────────────────────────

export interface PinchEvent {
  phase: 'start' | 'change' | 'end'
  /** Size relative to the start of the pinch: 1 at the start, 2 when the fingers are twice as far apart. */
  scale: number
  /** Change since the previous event, as a factor (multiply your zoom by it). */
  delta: number
  center: { x: number; y: number }
  /** Two fingers, or ctrl + wheel (a trackpad pinch on desktop). */
  source: 'pointers' | 'wheel'
  event: Event
}

export interface PinchOptions {
  /** Default ['touch', 'pen']. */
  pointerTypes?: readonly PointerKind[]
  /** Treat ctrl + wheel as a pinch and stop the browser zooming the page. Default true. */
  captureWheel?: boolean
  /** Wheel sensitivity. Default 0.01. */
  wheelSpeed?: number
  signal?: AbortSignal
}

/** Two-finger pinch (and ctrl + wheel on desktop). Returns the undo function. */
export function onPinch(target: GestureTarget, handler: (pinch: PinchEvent) => void, options: PinchOptions = {}): () => void {
  const types = options.pointerTypes ?? (['touch', 'pen'] as const)
  const captureWheel = options.captureWheel ?? true
  const wheelSpeed = options.wheelSpeed ?? 0.01
  const pointers = new Map<number, { x: number; y: number }>()
  let pinching: { start: number; scale: number } | undefined
  let wheel: { scale: number; timer: ReturnType<typeof setTimeout> } | undefined

  const pair = (): [{ x: number; y: number }, { x: number; y: number }] => {
    const [a, b] = [...pointers.values()]
    return [a as { x: number; y: number }, b as { x: number; y: number }]
  }
  const centerOf = (): { x: number; y: number } => {
    const [a, b] = pair()
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
  }

  const offs = [
    pointer(target, 'pointerdown', e => {
      if (!allowed(e, types)) return
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.size === 2) {
        const [a, b] = pair()
        pinching = { start: Math.max(distance(a.x, a.y, b.x, b.y), 1), scale: 1 }
        handler({ phase: 'start', scale: 1, delta: 1, center: centerOf(), source: 'pointers', event: e })
      }
    }, options.signal),
    pointer(target, 'pointermove', e => {
      const p = pointers.get(e.pointerId)
      if (!p) return
      p.x = e.clientX
      p.y = e.clientY
      if (!pinching || pointers.size < 2) return
      const [a, b] = pair()
      const scale = distance(a.x, a.y, b.x, b.y) / pinching.start
      const delta = scale / pinching.scale
      pinching.scale = scale
      handler({ phase: 'change', scale, delta, center: centerOf(), source: 'pointers', event: e })
    }, options.signal),
    ...(['pointerup', 'pointercancel'] as const).map(type => pointer(target, type, e => {
      if (!pointers.delete(e.pointerId)) return
      if (pinching && pointers.size < 2) {
        const scale = pinching.scale
        pinching = undefined
        handler({ phase: 'end', scale, delta: 1, center: { x: e.clientX, y: e.clientY }, source: 'pointers', event: e })
      }
    }, options.signal)),
    listen(target, 'wheel', (event: Event) => {
      const e = event as WheelEvent
      if (!e.ctrlKey) return
      if (captureWheel) e.preventDefault()
      const factor = Math.exp(-e.deltaY * wheelSpeed)
      const center = { x: e.clientX, y: e.clientY }
      if (!wheel) {
        wheel = { scale: 1, timer: setTimeout(() => undefined, 0) }
        handler({ phase: 'start', scale: 1, delta: 1, center, source: 'wheel', event: e })
      }
      clearTimeout(wheel.timer)
      wheel.scale *= factor
      handler({ phase: 'change', scale: wheel.scale, delta: factor, center, source: 'wheel', event: e })
      wheel.timer = setTimeout(() => {
        const done = wheel
        wheel = undefined
        if (done) handler({ phase: 'end', scale: done.scale, delta: 1, center, source: 'wheel', event: e })
      }, 150)
    }, { passive: !captureWheel, signal: options.signal }),
  ]
  return () => {
    offs.forEach(off => off())
    if (wheel) clearTimeout(wheel.timer)
  }
}

// ── pull to refresh ────────────────────────────────────────────────────────────

export interface PullOptions {
  /** How far to pull in px before releasing refreshes. Default 70. */
  threshold?: number
  /** The pull stops growing here. Default twice the threshold. */
  maxPull?: number
  /** progress goes 0 to 1 while pulling (1 while refreshing), distance is in px. */
  onProgress?: (progress: number, distance: number) => void
  /** Default ['touch', 'pen']. */
  pointerTypes?: readonly PointerKind[]
  signal?: AbortSignal
}

/** For a scroll container: pulling down from the very top and releasing calls handler. If it returns a promise, progress stays at 1 until it settles. */
export function onPullToRefresh(target: GestureTarget, handler: () => void | Promise<unknown>, options: PullOptions = {}): () => void {
  const threshold = options.threshold ?? 70
  const maxPull = options.maxPull ?? threshold * 2
  const types = options.pointerTypes ?? (['touch', 'pen'] as const)
  let pull: { id: number; startY: number; dist: number } | undefined
  const progress = (value: number, dist: number): void => options.onProgress?.(value, dist)
  const atTop = (): boolean => (target.scrollTop ?? 0) <= 0

  const end = (e: PointerEvent): void => {
    if (!pull || e.pointerId !== pull.id) return
    const done = pull.dist >= threshold
    pull = undefined
    if (!done) { progress(0, 0); return }
    progress(1, threshold)
    const settle = (): void => progress(0, 0)
    Promise.resolve(handler()).then(settle, settle)
  }

  const offs = [
    pointer(target, 'pointerdown', e => {
      if (!allowed(e, types) || !atTop()) return
      pull = { id: e.pointerId, startY: e.clientY, dist: 0 }
    }, options.signal),
    pointer(target, 'pointermove', e => {
      if (!pull || e.pointerId !== pull.id) return
      const dy = e.clientY - pull.startY
      if (!atTop() || dy <= 0) {
        if (pull.dist > 0) { pull.dist = 0; progress(0, 0) }
        return
      }
      pull.dist = Math.min(dy, maxPull)
      progress(Math.min(pull.dist / threshold, 1), pull.dist)
    }, options.signal),
    pointer(target, 'pointerup', end, options.signal),
    pointer(target, 'pointercancel', e => { if (pull && e.pointerId === pull.id) { pull = undefined; progress(0, 0) } }, options.signal),
  ]
  return () => offs.forEach(off => off())
}

// ── context action: right click on desktop, long press on a phone ──────────────

export interface ContextEvent {
  x: number
  y: number
  source: 'contextmenu' | 'longpress'
  event: Event
}

export interface ContextOptions {
  /** Long press length for touch, in ms. Default 500. */
  longPressDelay?: number
  haptic?: boolean | number | readonly number[]
  signal?: AbortSignal
}

/** One handler for "open the menu": a right click with a mouse, a long press with a finger. The browser's own menu is suppressed. */
export function onContext(target: GestureTarget, handler: (context: ContextEvent) => void, options: ContextOptions = {}): () => void {
  let lastLongPress = -Infinity
  const offLong = onLongPress(target, press => {
    lastLongPress = Date.now()
    handler({ x: press.x, y: press.y, source: 'longpress', event: press.event })
  }, { delay: options.longPressDelay, pointerTypes: ['touch', 'pen'], haptic: options.haptic, signal: options.signal })
  const offMenu = listen(target, 'contextmenu', (event: Event) => {
    event.preventDefault()
    if (Date.now() - lastLongPress < 1000) return                 // the same gesture, already handled as a long press
    const e = event as MouseEvent
    handler({ x: e.clientX, y: e.clientY, source: 'contextmenu', event })
  }, { signal: options.signal })
  return () => { offLong(); offMenu() }
}
