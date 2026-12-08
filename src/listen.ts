export interface ListenOptions extends AddEventListenerOptions {
  /** Aborting this signal removes the listener. */
  signal?: AbortSignal
}

// Scrolling and touch listeners should not block the browser unless you say so.
const PASSIVE_BY_DEFAULT = new Set(['touchstart', 'touchmove', 'wheel', 'mousewheel', 'scroll'])

/**
 * addEventListener that returns its own undo function, understands AbortSignal, and makes scroll, wheel and touch
 * listeners passive unless you pass passive: false.
 */
export function listen<K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: ListenOptions): () => void
export function listen<K extends keyof DocumentEventMap>(target: Document, type: K, handler: (event: DocumentEventMap[K]) => void, options?: ListenOptions): () => void
export function listen<K extends keyof WindowEventMap>(target: Window, type: K, handler: (event: WindowEventMap[K]) => void, options?: ListenOptions): () => void
export function listen(target: EventTarget, type: string, handler: (event: Event) => void, options?: ListenOptions): () => void
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function listen(target: EventTarget, type: string, handler: (event: any) => void, options: ListenOptions = {}): () => void {
  if (options.signal?.aborted) return () => {}
  const opts: ListenOptions = { ...options }
  if (opts.passive === undefined && PASSIVE_BY_DEFAULT.has(type)) opts.passive = true
  target.addEventListener(type, handler as EventListener, opts)
  const off = (): void => target.removeEventListener(type, handler as EventListener, { capture: opts.capture })
  opts.signal?.addEventListener('abort', off, { once: true })
  return off
}

/** Event delegation: one listener on a root, called for events from elements matching a selector. */
export function delegate<K extends keyof HTMLElementEventMap>(
  root: ParentNode & EventTarget,
  selector: string,
  type: K,
  handler: (event: HTMLElementEventMap[K], match: Element) => void,
  options?: ListenOptions,
): () => void {
  return listen(root, type as string, (event: Event) => {
    const from = event.target as Element | null
    const match = from && typeof from.closest === 'function' ? from.closest(selector) : null
    if (match && (root as unknown as Node).contains(match)) handler(event as HTMLElementEventMap[K], match)
  }, options)
}

export interface Cancelable {
  /** Drop the pending call. */
  cancel(): void
  /** Run the pending call now. */
  flush(): void
}

/** Wait until calls stop coming for `wait` ms. leading: run on the first call too. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait: number, options: { leading?: boolean; trailing?: boolean } = {}): ((...args: A) => void) & Cancelable {
  const leading = options.leading ?? false
  const trailing = options.trailing ?? true
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: A | undefined
  const run = (): void => {
    const args = pending
    pending = undefined
    if (args) fn(...args)
  }
  const debounced = (...args: A): void => {
    const first = timer === undefined
    pending = args
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      if (trailing) run()
      else pending = undefined
    }, wait)
    if (first && leading) {
      pending = undefined
      fn(...args)
    }
  }
  debounced.cancel = (): void => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    pending = undefined
  }
  debounced.flush = (): void => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    run()
  }
  return debounced
}

/** Run at most once per `wait` ms. leading (default true): run on the first call; trailing (default true): run once more with the last arguments. */
export function throttle<A extends unknown[]>(fn: (...args: A) => void, wait: number, options: { leading?: boolean; trailing?: boolean } = {}): ((...args: A) => void) & Cancelable {
  const leading = options.leading ?? true
  const trailing = options.trailing ?? true
  let lastCall: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let pending: A | undefined
  const invoke = (args: A): void => {
    lastCall = Date.now()
    fn(...args)
  }
  const throttled = (...args: A): void => {
    const now = Date.now()
    if (lastCall === undefined && !leading) lastCall = now
    const remaining = lastCall === undefined ? 0 : wait - (now - lastCall)
    if (remaining <= 0) {
      if (timer !== undefined) clearTimeout(timer)
      timer = undefined
      pending = undefined
      invoke(args)
    } else if (trailing) {
      pending = args
      if (timer === undefined) {
        timer = setTimeout(() => {
          timer = undefined
          const last = pending
          pending = undefined
          if (last) invoke(last)
        }, remaining)
      }
    }
  }
  throttled.cancel = (): void => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    pending = undefined
  }
  throttled.flush = (): void => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    const last = pending
    pending = undefined
    if (last) invoke(last)
  }
  return throttled
}

type Vibrating = { vibrate?: (pattern: number | number[]) => boolean }
const navigatorOrUndefined = (): (Navigator & Vibrating) | undefined => (typeof navigator !== 'undefined' ? (navigator as Navigator & Vibrating) : undefined)

/** Is a vibration motor available? (Android browsers; iOS Safari has none.) */
export function supportsHaptics(): boolean {
  return typeof navigatorOrUndefined()?.vibrate === 'function'
}

/** A short tap of vibration. Returns false where the device or browser cannot do it. */
export function haptic(pattern: number | number[] = 10): boolean {
  const nav = navigatorOrUndefined()
  return typeof nav?.vibrate === 'function' ? nav.vibrate(pattern) : false
}

/** Does this device have a touch screen? */
export function isTouchDevice(): boolean {
  if (typeof window !== 'undefined' && 'ontouchstart' in window) return true
  return (navigatorOrUndefined()?.maxTouchPoints ?? 0) > 0
}
