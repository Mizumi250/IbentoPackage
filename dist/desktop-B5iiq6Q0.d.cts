interface ListenOptions extends AddEventListenerOptions {
  /** Aborting this signal removes the listener. */
  signal?: AbortSignal;
}
/**
 * addEventListener that returns its own undo function, understands AbortSignal, and makes scroll, wheel and touch
 * listeners passive unless you pass passive: false.
 */
declare function listen<K extends keyof HTMLElementEventMap>(target: HTMLElement, type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: ListenOptions): () => void;
declare function listen<K extends keyof DocumentEventMap>(target: Document, type: K, handler: (event: DocumentEventMap[K]) => void, options?: ListenOptions): () => void;
declare function listen<K extends keyof WindowEventMap>(target: Window, type: K, handler: (event: WindowEventMap[K]) => void, options?: ListenOptions): () => void;
declare function listen(target: EventTarget, type: string, handler: (event: Event) => void, options?: ListenOptions): () => void;
/** Event delegation: one listener on a root, called for events from elements matching a selector. */
declare function delegate<K extends keyof HTMLElementEventMap>(root: ParentNode & EventTarget, selector: string, type: K, handler: (event: HTMLElementEventMap[K], match: Element) => void, options?: ListenOptions): () => void;
interface Cancelable {
  /** Drop the pending call. */
  cancel(): void;
  /** Run the pending call now. */
  flush(): void;
}
/** Wait until calls stop coming for `wait` ms. leading: run on the first call too. */
declare function debounce<A extends unknown[]>(fn: (...args: A) => void, wait: number, options?: {
  leading?: boolean;
  trailing?: boolean;
}): ((...args: A) => void) & Cancelable;
/** Run at most once per `wait` ms. leading (default true): run on the first call; trailing (default true): run once more with the last arguments. */
declare function throttle<A extends unknown[]>(fn: (...args: A) => void, wait: number, options?: {
  leading?: boolean;
  trailing?: boolean;
}): ((...args: A) => void) & Cancelable;
/** Is a vibration motor available? (Android browsers; iOS Safari has none.) */
declare function supportsHaptics(): boolean;
/** A short tap of vibration. Returns false where the device or browser cannot do it. */
declare function haptic(pattern?: number | number[]): boolean;
/** Does this device have a touch screen? */
declare function isTouchDevice(): boolean;
type PointerKind = 'touch' | 'pen' | 'mouse';
/** Anything you can listen on; an element's inline style is used for touch-action when it has one. */
type GestureTarget = EventTarget & {
  style?: CSSStyleDeclaration;
  scrollTop?: number;
};
type SwipeDirection = 'left' | 'right' | 'up' | 'down';
interface SwipeEvent {
  direction: SwipeDirection;
  /** Distance along the swipe axis, in px. */
  distance: number;
  /** px per millisecond along the swipe axis. */
  velocity: number;
  /** ms from touch down to release. */
  duration: number;
  deltaX: number;
  deltaY: number;
  pointerType: PointerKind;
  event: PointerEvent;
}
interface SwipeOptions {
  /** Minimum distance in px. Default 40. */
  threshold?: number;
  /** Longest swipe in ms. Default 800. */
  maxDuration?: number;
  /** Slowest swipe in px/ms. Default 0.1. */
  minVelocity?: number;
  /** Only report these directions. Default all four. */
  directions?: readonly SwipeDirection[];
  /** Which pointers count. Default all; use ['touch', 'pen'] to ignore mouse drags. */
  pointerTypes?: readonly PointerKind[];
  /** Set touch-action on the element so the browser leaves the swipe axis to you (restored on cleanup). Default true. */
  touchAction?: boolean;
  signal?: AbortSignal;
}
/** Calls handler when the pointer goes down, moves mostly in a straight line past the threshold, and is released quickly. Returns the undo function. */
declare function onSwipe(target: GestureTarget, handler: (swipe: SwipeEvent) => void, options?: SwipeOptions): () => void;
interface LongPressEvent {
  x: number;
  y: number;
  duration: number;
  pointerType: PointerKind;
  event: PointerEvent;
}
interface LongPressOptions {
  /** ms to hold. Default 500. */
  delay?: number;
  /** px the pointer may wander before the press is cancelled. Default 10. */
  moveTolerance?: number;
  pointerTypes?: readonly PointerKind[];
  /** Vibrate when it fires: true, a duration, or a pattern. Default off. */
  haptic?: boolean | number | readonly number[];
  /** Swallow the click the browser sends on release after a long press. Default true. */
  suppressClick?: boolean;
  signal?: AbortSignal;
}
/** Calls handler once the pointer has been held in place for `delay` ms. Returns the undo function. */
declare function onLongPress(target: GestureTarget, handler: (press: LongPressEvent) => void, options?: LongPressOptions): () => void;
interface DoubleTapEvent {
  x: number;
  y: number;
  pointerType: PointerKind;
  event: PointerEvent;
}
interface DoubleTapOptions {
  /** Longest gap between the two taps in ms. Default 300. */
  maxDelay?: number;
  /** How far apart the two taps may land, in px. Default 30. */
  maxDistance?: number;
  /** Longest single tap in ms. Default 250. */
  maxTapDuration?: number;
  /** How far one tap may wander, in px. Default 10. */
  moveTolerance?: number;
  pointerTypes?: readonly PointerKind[];
  signal?: AbortSignal;
}
/** Calls handler on two quick taps (or clicks) in nearly the same place. Returns the undo function. */
declare function onDoubleTap(target: GestureTarget, handler: (tap: DoubleTapEvent) => void, options?: DoubleTapOptions): () => void;
interface PinchEvent {
  phase: 'start' | 'change' | 'end';
  /** Size relative to the start of the pinch: 1 at the start, 2 when the fingers are twice as far apart. */
  scale: number;
  /** Change since the previous event, as a factor (multiply your zoom by it). */
  delta: number;
  center: {
    x: number;
    y: number;
  };
  /** Two fingers, or ctrl + wheel (a trackpad pinch on desktop). */
  source: 'pointers' | 'wheel';
  event: Event;
}
interface PinchOptions {
  /** Default ['touch', 'pen']. */
  pointerTypes?: readonly PointerKind[];
  /** Treat ctrl + wheel as a pinch and stop the browser zooming the page. Default true. */
  captureWheel?: boolean;
  /** Wheel sensitivity. Default 0.01. */
  wheelSpeed?: number;
  signal?: AbortSignal;
}
/** Two-finger pinch (and ctrl + wheel on desktop). Returns the undo function. */
declare function onPinch(target: GestureTarget, handler: (pinch: PinchEvent) => void, options?: PinchOptions): () => void;
interface PullOptions {
  /** How far to pull in px before releasing refreshes. Default 70. */
  threshold?: number;
  /** The pull stops growing here. Default twice the threshold. */
  maxPull?: number;
  /** progress goes 0 to 1 while pulling (1 while refreshing), distance is in px. */
  onProgress?: (progress: number, distance: number) => void;
  /** Default ['touch', 'pen']. */
  pointerTypes?: readonly PointerKind[];
  signal?: AbortSignal;
}
/** For a scroll container: pulling down from the very top and releasing calls handler. If it returns a promise, progress stays at 1 until it settles. */
declare function onPullToRefresh(target: GestureTarget, handler: () => void | Promise<unknown>, options?: PullOptions): () => void;
interface ContextEvent {
  x: number;
  y: number;
  source: 'contextmenu' | 'longpress';
  event: Event;
}
interface ContextOptions {
  /** Long press length for touch, in ms. Default 500. */
  longPressDelay?: number;
  haptic?: boolean | number | readonly number[];
  signal?: AbortSignal;
}
/** One handler for "open the menu": a right click with a mouse, a long press with a finger. The browser's own menu is suppressed. */
declare function onContext(target: GestureTarget, handler: (context: ContextEvent) => void, options?: ContextOptions): () => void;
interface HotkeyOptions {
  /** Where to listen. Default document. */
  target?: EventTarget;
  /** Call preventDefault when a shortcut matches (so ctrl+s does not open the save dialog). Default true. */
  preventDefault?: boolean;
  /** Do not fire plain shortcuts (no ctrl, alt or meta) while the user types in an input, textarea, select or editable element. Default true. */
  ignoreInputs?: boolean;
  /** Longest pause inside a sequence like "g i", in ms. Default 1000. */
  sequenceTimeout?: number;
  /** Default 'keydown'. */
  event?: 'keydown' | 'keyup';
  signal?: AbortSignal;
}
interface Step {
  key: string;
  ctrl: boolean;
  shift: boolean;
  alt: boolean;
  meta: boolean;
}
/** macOS and iOS, where "mod" means the Command key instead of Control. */
declare function isApplePlatform(): boolean;
/**
 * "ctrl+shift+k" is one step; "g i" is a sequence of two. Modifiers: ctrl, shift, alt (option), meta (cmd), and
 * mod (cmd on Apple, ctrl elsewhere). Keys are event.key names in lowercase, with aliases (esc, space, plus, up, down...).
 */
declare function parseHotkey(combo: string, apple?: boolean): Step[];
/** Calls handler(event, combo) when a shortcut (or one of several, or a sequence) is pressed. Returns the undo function. */
declare function onHotkey(combos: string | readonly string[], handler: (event: KeyboardEvent, combo: string) => void, options?: HotkeyOptions): () => void;
interface OutsideClickOptions {
  /** Which events count. Default ['pointerdown']. */
  events?: readonly string[];
  /** Where to listen. Default document. */
  target?: EventTarget;
  signal?: AbortSignal;
}
type MaybeElements = Element | null | undefined | readonly (Element | null | undefined)[];
/** Calls handler for a press outside the given element(s): close a menu, a popover, a dialog. Returns the undo function. */
declare function onOutsideClick(inside: MaybeElements | (() => MaybeElements), handler: (event: Event) => void, options?: OutsideClickOptions): () => void;
interface FileDropEvent {
  /** Files that passed the accept filter. */
  files: File[];
  /** Files the filter turned away. */
  rejected: File[];
  event: DragEvent;
}
interface FileDropOptions {
  /** MIME types ("image/png", "image/*") and extensions (".csv"). Default: everything. */
  accept?: readonly string[];
  /** Keep only the first accepted file. Default true (multiple files allowed). */
  multiple?: boolean;
  /** Called with true when a file is dragged over the target, false when it leaves or is dropped. */
  onDragChange?: (active: boolean) => void;
  signal?: AbortSignal;
}
/** Does this file match an accept list of MIME types, wildcards and extensions? */
declare function acceptsFile(file: {
  name: string;
  type: string;
}, accept: readonly string[]): boolean;
/** Make an element a drop zone for files from the desktop. Returns the undo function. */
declare function onFileDrop(target: EventTarget, handler: (drop: FileDropEvent) => void, options?: FileDropOptions): () => void;
export { onSwipe as A, SwipeEvent as C, onLongPress as D, onDoubleTap as E, haptic as F, isTouchDevice as I, listen as L, ListenOptions as M, debounce as N, onPinch as O, delegate as P, supportsHaptics as R, SwipeDirection as S, onContext as T, LongPressOptions as _, acceptsFile as a, PointerKind as b, onHotkey as c, ContextEvent as d, ContextOptions as f, LongPressEvent as g, GestureTarget as h, OutsideClickOptions as i, Cancelable as j, onPullToRefresh as k, onOutsideClick as l, DoubleTapOptions as m, FileDropOptions as n, isApplePlatform as o, DoubleTapEvent as p, HotkeyOptions as r, onFileDrop as s, FileDropEvent as t, parseHotkey as u, PinchEvent as v, SwipeOptions as w, PullOptions as x, PinchOptions as y, throttle as z };