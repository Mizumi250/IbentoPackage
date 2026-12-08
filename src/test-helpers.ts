// Test helpers only. Not shipped (it sits under src/).

/** An element-like EventTarget: style, scrollTop and tagName are all the gestures read. */
export class FakeElement extends EventTarget {
  style: Record<string, string> = {}
  scrollTop = 0
  tagName = 'DIV'
  isContentEditable = false
  contains(): boolean { return false }
}

/** An event with extra properties, standing in for PointerEvent, KeyboardEvent, DragEvent, WheelEvent. */
export function fire(target: EventTarget, type: string, props: Record<string, unknown> = {}, EventClass: typeof Event = Event): Event {
  const event = new EventClass(type, { bubbles: true, cancelable: true })
  for (const [name, value] of Object.entries(props)) Object.defineProperty(event, name, { value, configurable: true })
  target.dispatchEvent(event)
  return event
}

export interface PointerProps { id?: number; x?: number; y?: number; t?: number; kind?: string; button?: number }

export function pointer(target: EventTarget, type: string, p: PointerProps = {}, EventClass: typeof Event = Event): Event {
  return fire(target, type, { pointerId: p.id ?? 1, clientX: p.x ?? 0, clientY: p.y ?? 0, timeStamp: p.t ?? 0, pointerType: p.kind ?? 'touch', button: p.button ?? 0, isPrimary: true }, EventClass)
}

/** Touch down, move and lift: a straight drag from (x1, y1) to (x2, y2) lasting `ms`. */
export function drag(target: EventTarget, x1: number, y1: number, x2: number, y2: number, ms = 100, kind = 'touch', EventClass: typeof Event = Event): void {
  pointer(target, 'pointerdown', { x: x1, y: y1, t: 1000, kind }, EventClass)
  pointer(target, 'pointermove', { x: (x1 + x2) / 2, y: (y1 + y2) / 2, t: 1000 + ms / 2, kind }, EventClass)
  pointer(target, 'pointerup', { x: x2, y: y2, t: 1000 + ms, kind }, EventClass)
}

export function key(target: EventTarget, props: { key: string; code?: string; ctrl?: boolean; shift?: boolean; alt?: boolean; meta?: boolean; target?: unknown }, type = 'keydown', EventClass: typeof Event = Event): Event {
  return fire(target, type, { key: props.key, code: props.code, ctrlKey: !!props.ctrl, shiftKey: !!props.shift, altKey: !!props.alt, metaKey: !!props.meta, isComposing: false, ...(props.target ? { target: props.target } : {}) }, EventClass)
}

export function fileOf(name: string, type = ''): { name: string; type: string; size: number } {
  return { name, type, size: 1 }
}
