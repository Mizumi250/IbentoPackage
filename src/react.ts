import { useEffect, useRef, useState } from 'react'
import {
  onContext, onDoubleTap, onLongPress, onPinch, onPullToRefresh, onSwipe,
  type ContextEvent, type ContextOptions, type DoubleTapEvent, type DoubleTapOptions, type LongPressEvent, type LongPressOptions,
  type PinchEvent, type PinchOptions, type PullOptions, type SwipeEvent, type SwipeOptions,
} from './gestures'
import { onFileDrop, onHotkey, onOutsideClick, type FileDropEvent, type FileDropOptions, type HotkeyOptions, type OutsideClickOptions } from './desktop'
import { listen, type ListenOptions } from './listen'

/** What useRef returns, in any React version. */
export type RefLike<T> = { readonly current: T | null }

// The latest value without re-subscribing: handlers change on every render, listeners should not.
function useLatest<T>(value: T): { current: T } {
  const ref = useRef(value)
  ref.current = value
  return ref
}

// A stable key for an options object, so inline `{ threshold: 50 }` does not re-subscribe on every render.
const keyOf = (options: object | undefined): string => JSON.stringify(options ?? {}, (_name, value) => (typeof value === 'function' || (typeof AbortSignal !== 'undefined' && value instanceof AbortSignal) ? undefined : value))

export function useSwipe<T extends HTMLElement>(ref: RefLike<T>, handler: (swipe: SwipeEvent) => void, options?: SwipeOptions): void {
  const latest = useLatest(handler)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    return el ? onSwipe(el, swipe => latest.current(swipe), options) : undefined
  }, [ref, key])
}

export function useLongPress<T extends HTMLElement>(ref: RefLike<T>, handler: (press: LongPressEvent) => void, options?: LongPressOptions): void {
  const latest = useLatest(handler)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    return el ? onLongPress(el, press => latest.current(press), options) : undefined
  }, [ref, key])
}

export function useDoubleTap<T extends HTMLElement>(ref: RefLike<T>, handler: (tap: DoubleTapEvent) => void, options?: DoubleTapOptions): void {
  const latest = useLatest(handler)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    return el ? onDoubleTap(el, tap => latest.current(tap), options) : undefined
  }, [ref, key])
}

export function usePinch<T extends HTMLElement>(ref: RefLike<T>, handler: (pinch: PinchEvent) => void, options?: PinchOptions): void {
  const latest = useLatest(handler)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    return el ? onPinch(el, pinch => latest.current(pinch), options) : undefined
  }, [ref, key])
}

export function usePullToRefresh<T extends HTMLElement>(ref: RefLike<T>, handler: () => void | Promise<unknown>, options?: PullOptions): void {
  const latest = useLatest(handler)
  const latestOptions = useLatest(options)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    return el ? onPullToRefresh(el, () => latest.current(), { ...options, onProgress: (progress, distance) => latestOptions.current?.onProgress?.(progress, distance) }) : undefined
  }, [ref, key])
}

export function useContextAction<T extends HTMLElement>(ref: RefLike<T>, handler: (context: ContextEvent) => void, options?: ContextOptions): void {
  const latest = useLatest(handler)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    return el ? onContext(el, context => latest.current(context), options) : undefined
  }, [ref, key])
}

/** Keyboard shortcuts: useHotkey('mod+k', open), useHotkey(['g i', 'ctrl+/'], handler). */
export function useHotkey(combos: string | readonly string[], handler: (event: KeyboardEvent, combo: string) => void, options?: HotkeyOptions): void {
  const latest = useLatest(handler)
  const key = `${typeof combos === 'string' ? combos : combos.join('|')}${keyOf(options)}`
  useEffect(() => onHotkey(combos, (event, combo) => latest.current(event, combo), options), [key])
}

/** Calls handler for a press outside the element(s) the refs point to. */
export function useOutsideClick(refs: RefLike<Element> | readonly RefLike<Element>[], handler: (event: Event) => void, options?: OutsideClickOptions): void {
  const latest = useLatest(handler)
  const latestRefs = useLatest(refs)
  const key = keyOf(options)
  useEffect(() => onOutsideClick(() => ([] as RefLike<Element>[]).concat(latestRefs.current as RefLike<Element>[]).map(r => r.current), event => latest.current(event), options), [key])
}

/** Makes the element a file drop zone. Returns true while a file is being dragged over it. */
export function useFileDrop<T extends HTMLElement>(ref: RefLike<T>, handler: (drop: FileDropEvent) => void, options?: FileDropOptions): boolean {
  const [dragging, setDragging] = useState(false)
  const latest = useLatest(handler)
  const latestOptions = useLatest(options)
  const key = keyOf(options)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    return onFileDrop(el, drop => latest.current(drop), {
      ...options,
      onDragChange: active => {
        setDragging(active)
        latestOptions.current?.onDragChange?.(active)
      },
    })
  }, [ref, key])
  return dragging
}

/** addEventListener for a ref, window or document, removed on unmount. The handler can change every render. */
export function useEvent<K extends keyof WindowEventMap>(target: Window | null | undefined, type: K, handler: (event: WindowEventMap[K]) => void, options?: ListenOptions): void
export function useEvent<K extends keyof DocumentEventMap>(target: Document | null | undefined, type: K, handler: (event: DocumentEventMap[K]) => void, options?: ListenOptions): void
export function useEvent<K extends keyof HTMLElementEventMap, T extends HTMLElement>(target: RefLike<T> | T | null | undefined, type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: ListenOptions): void
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function useEvent(target: any, type: string, handler: (event: any) => void, options?: ListenOptions): void {
  const latest = useLatest(handler)
  const key = `${type}${keyOf(options)}`
  useEffect(() => {
    const resolved: EventTarget | null | undefined = target && typeof target === 'object' && 'current' in target && typeof target.addEventListener !== 'function' ? target.current : target
    return resolved ? listen(resolved, type, (event: Event) => latest.current(event), options) : undefined
  }, [target, key])
}
