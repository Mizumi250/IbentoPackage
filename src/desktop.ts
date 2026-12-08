import { listen } from './listen'

// ── hotkeys ────────────────────────────────────────────────────────────────────

export interface HotkeyOptions {
  /** Where to listen. Default document. */
  target?: EventTarget
  /** Call preventDefault when a shortcut matches (so ctrl+s does not open the save dialog). Default true. */
  preventDefault?: boolean
  /** Do not fire plain shortcuts (no ctrl, alt or meta) while the user types in an input, textarea, select or editable element. Default true. */
  ignoreInputs?: boolean
  /** Longest pause inside a sequence like "g i", in ms. Default 1000. */
  sequenceTimeout?: number
  /** Default 'keydown'. */
  event?: 'keydown' | 'keyup'
  signal?: AbortSignal
}

interface Step {
  key: string
  ctrl: boolean
  shift: boolean
  alt: boolean
  meta: boolean
}

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape', space: ' ', spacebar: ' ', plus: '+', up: 'arrowup', down: 'arrowdown', left: 'arrowleft', right: 'arrowright',
  del: 'delete', return: 'enter', ins: 'insert', pgup: 'pageup', pgdn: 'pagedown',
}

/** macOS and iOS, where "mod" means the Command key instead of Control. */
export function isApplePlatform(): boolean {
  const nav = typeof navigator !== 'undefined' ? navigator : undefined
  return /Mac|iPhone|iPad|iPod/i.test(nav?.platform ?? '') || /Mac OS|iPhone|iPad/i.test(nav?.userAgent ?? '')
}

/**
 * "ctrl+shift+k" is one step; "g i" is a sequence of two. Modifiers: ctrl, shift, alt (option), meta (cmd), and
 * mod (cmd on Apple, ctrl elsewhere). Keys are event.key names in lowercase, with aliases (esc, space, plus, up, down...).
 */
export function parseHotkey(combo: string, apple: boolean = isApplePlatform()): Step[] {
  const steps = combo.trim().split(/\s+/).filter(Boolean).map(part => {
    const step: Step = { key: '', ctrl: false, shift: false, alt: false, meta: false }
    for (const raw of part.split('+')) {
      const token = raw.toLowerCase()
      if (token === 'ctrl' || token === 'control') step.ctrl = true
      else if (token === 'shift') step.shift = true
      else if (token === 'alt' || token === 'option' || token === 'opt') step.alt = true
      else if (token === 'meta' || token === 'cmd' || token === 'command' || token === 'super' || token === 'win') step.meta = true
      else if (token === 'mod') { if (apple) step.meta = true; else step.ctrl = true }
      else if (token === '') throw new Error(`Invalid hotkey "${combo}": use "plus" for the + key`)
      else if (step.key !== '') throw new Error(`Invalid hotkey "${combo}": more than one key in "${part}"`)
      else step.key = KEY_ALIASES[token] ?? token
    }
    if (step.key === '') throw new Error(`Invalid hotkey "${combo}": "${part}" has no key`)
    return step
  })
  if (steps.length === 0) throw new Error('Invalid hotkey: empty')
  return steps
}

// Letters and digits also match by physical key, so shortcuts keep working on other layouts and with alt held on a Mac.
function codeMatches(code: string | undefined, key: string): boolean {
  if (!code || key.length !== 1) return false
  if (/[a-z]/.test(key)) return code === `Key${key.toUpperCase()}`
  if (/[0-9]/.test(key)) return code === `Digit${key}` || code === `Numpad${key}`
  return false
}

function matches(e: KeyboardEvent, step: Step): boolean {
  if (e.ctrlKey !== step.ctrl || e.shiftKey !== step.shift || e.altKey !== step.alt || e.metaKey !== step.meta) return false
  const key = (e.key ?? '').toLowerCase()
  return key === step.key || codeMatches(e.code, step.key)
}

function isEditable(target: EventTarget | null): boolean {
  const el = target as (HTMLElement & { isContentEditable?: boolean }) | null
  if (!el || typeof el.tagName !== 'string') return false
  const tag = el.tagName.toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true
}

/** Calls handler(event, combo) when a shortcut (or one of several, or a sequence) is pressed. Returns the undo function. */
export function onHotkey(combos: string | readonly string[], handler: (event: KeyboardEvent, combo: string) => void, options: HotkeyOptions = {}): () => void {
  const target = options.target ?? (typeof document !== 'undefined' ? document : undefined)
  if (!target) return () => {}
  const preventDefault = options.preventDefault ?? true
  const ignoreInputs = options.ignoreInputs ?? true
  const timeout = options.sequenceTimeout ?? 1000
  const compiled = (typeof combos === 'string' ? [combos] : [...combos]).map(combo => ({ combo, steps: parseHotkey(combo) }))
  const progress = new Map<string, number>()
  let timer: ReturnType<typeof setTimeout> | undefined

  const off = listen(target, options.event ?? 'keydown', (event: Event) => {
    const e = event as KeyboardEvent
    if (e.isComposing) return
    const typing = ignoreInputs && isEditable(e.target)
    const fits = (step: Step): boolean => !(typing && !step.ctrl && !step.meta && !step.alt) && matches(e, step)
    let advanced = false
    for (const entry of compiled) {
      let index = progress.get(entry.combo) ?? 0
      if (!fits(entry.steps[index] as Step)) {
        progress.delete(entry.combo)
        index = 0
        if (!fits(entry.steps[0] as Step)) continue            // a wrong key restarts the sequence, if it can start it
      }
      if (index + 1 === entry.steps.length) {
        progress.delete(entry.combo)
        if (preventDefault) e.preventDefault()
        handler(e, entry.combo)
      } else {
        progress.set(entry.combo, index + 1)
        advanced = true
      }
    }
    if (timer !== undefined) clearTimeout(timer)
    timer = advanced ? setTimeout(() => progress.clear(), timeout) : undefined
  }, { signal: options.signal })
  return () => {
    off()
    if (timer !== undefined) clearTimeout(timer)
  }
}

// ── clicks outside ─────────────────────────────────────────────────────────────

export interface OutsideClickOptions {
  /** Which events count. Default ['pointerdown']. */
  events?: readonly string[]
  /** Where to listen. Default document. */
  target?: EventTarget
  signal?: AbortSignal
}

type MaybeElements = Element | null | undefined | readonly (Element | null | undefined)[]

/** Calls handler for a press outside the given element(s): close a menu, a popover, a dialog. Returns the undo function. */
export function onOutsideClick(inside: MaybeElements | (() => MaybeElements), handler: (event: Event) => void, options: OutsideClickOptions = {}): () => void {
  const target = options.target ?? (typeof document !== 'undefined' ? document : undefined)
  if (!target) return () => {}
  const resolve = (): Element[] => {
    const value = typeof inside === 'function' ? inside() : inside
    return ([] as unknown[]).concat(value as unknown).filter(Boolean) as Element[]
  }
  const offs = (options.events ?? ['pointerdown']).map(type => listen(target, type, (event: Event) => {
    const path = typeof event.composedPath === 'function' ? event.composedPath() : []
    const from = event.target as Node | null
    const isInside = resolve().some(el => path.includes(el) || (from !== null && typeof el.contains === 'function' && el.contains(from)))
    if (!isInside) handler(event)
  }, { signal: options.signal }))
  return () => offs.forEach(off => off())
}

// ── file drop ──────────────────────────────────────────────────────────────────

export interface FileDropEvent {
  /** Files that passed the accept filter. */
  files: File[]
  /** Files the filter turned away. */
  rejected: File[]
  event: DragEvent
}

export interface FileDropOptions {
  /** MIME types ("image/png", "image/*") and extensions (".csv"). Default: everything. */
  accept?: readonly string[]
  /** Keep only the first accepted file. Default true (multiple files allowed). */
  multiple?: boolean
  /** Called with true when a file is dragged over the target, false when it leaves or is dropped. */
  onDragChange?: (active: boolean) => void
  signal?: AbortSignal
}

/** Does this file match an accept list of MIME types, wildcards and extensions? */
export function acceptsFile(file: { name: string; type: string }, accept: readonly string[]): boolean {
  if (accept.length === 0) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return accept.some(rule => {
    const r = rule.trim().toLowerCase()
    if (r.startsWith('.')) return name.endsWith(r)
    if (r.endsWith('/*')) return type.startsWith(r.slice(0, -1))
    return type === r
  })
}

const hasFiles = (e: DragEvent): boolean => Array.from(e.dataTransfer?.types ?? []).includes('Files')

/** Make an element a drop zone for files from the desktop. Returns the undo function. */
export function onFileDrop(target: EventTarget, handler: (drop: FileDropEvent) => void, options: FileDropOptions = {}): () => void {
  const accept = options.accept ?? []
  const multiple = options.multiple ?? true
  let depth = 0
  const setActive = (active: boolean): void => options.onDragChange?.(active)

  const offs = [
    listen(target, 'dragenter', (event: Event) => {
      const e = event as DragEvent
      if (!hasFiles(e)) return
      e.preventDefault()
      depth += 1
      if (depth === 1) setActive(true)
    }, { signal: options.signal }),
    listen(target, 'dragover', (event: Event) => {
      const e = event as DragEvent
      if (!hasFiles(e)) return
      e.preventDefault()                                           // without this the browser refuses the drop
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }, { signal: options.signal }),
    listen(target, 'dragleave', (event: Event) => {
      if (!hasFiles(event as DragEvent) || depth === 0) return
      depth -= 1
      if (depth === 0) setActive(false)
    }, { signal: options.signal }),
    listen(target, 'drop', (event: Event) => {
      const e = event as DragEvent
      if (!hasFiles(e)) return
      e.preventDefault()
      const wasActive = depth > 0
      depth = 0
      if (wasActive) setActive(false)
      const all = Array.from(e.dataTransfer?.files ?? [])
      const files = all.filter(file => acceptsFile(file, accept))
      const rejected = all.filter(file => !acceptsFile(file, accept))
      const kept = multiple ? files : files.slice(0, 1)
      if (kept.length > 0 || rejected.length > 0) handler({ files: kept, rejected: multiple ? rejected : [...rejected, ...files.slice(1)], event: e })
    }, { signal: options.signal }),
  ]
  return () => offs.forEach(off => off())
}
