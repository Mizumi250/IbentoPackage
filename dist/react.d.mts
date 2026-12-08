import { C as SwipeEvent, M as ListenOptions, _ as LongPressOptions, d as ContextEvent, f as ContextOptions, g as LongPressEvent, i as OutsideClickOptions, m as DoubleTapOptions, n as FileDropOptions, p as DoubleTapEvent, r as HotkeyOptions, t as FileDropEvent, v as PinchEvent, w as SwipeOptions, x as PullOptions, y as PinchOptions } from "./desktop-B5iiq6Q0.mjs";
/** What useRef returns, in any React version. */
export type RefLike<T> = {
  readonly current: T | null;
};
export declare function useSwipe<T extends HTMLElement>(ref: RefLike<T>, handler: (swipe: SwipeEvent) => void, options?: SwipeOptions): void;
export declare function useLongPress<T extends HTMLElement>(ref: RefLike<T>, handler: (press: LongPressEvent) => void, options?: LongPressOptions): void;
export declare function useDoubleTap<T extends HTMLElement>(ref: RefLike<T>, handler: (tap: DoubleTapEvent) => void, options?: DoubleTapOptions): void;
export declare function usePinch<T extends HTMLElement>(ref: RefLike<T>, handler: (pinch: PinchEvent) => void, options?: PinchOptions): void;
export declare function usePullToRefresh<T extends HTMLElement>(ref: RefLike<T>, handler: () => void | Promise<unknown>, options?: PullOptions): void;
export declare function useContextAction<T extends HTMLElement>(ref: RefLike<T>, handler: (context: ContextEvent) => void, options?: ContextOptions): void;
/** Keyboard shortcuts: useHotkey('mod+k', open), useHotkey(['g i', 'ctrl+/'], handler). */
export declare function useHotkey(combos: string | readonly string[], handler: (event: KeyboardEvent, combo: string) => void, options?: HotkeyOptions): void;
/** Calls handler for a press outside the element(s) the refs point to. */
export declare function useOutsideClick(refs: RefLike<Element> | readonly RefLike<Element>[], handler: (event: Event) => void, options?: OutsideClickOptions): void;
/** Makes the element a file drop zone. Returns true while a file is being dragged over it. */
export declare function useFileDrop<T extends HTMLElement>(ref: RefLike<T>, handler: (drop: FileDropEvent) => void, options?: FileDropOptions): boolean;
/** addEventListener for a ref, window or document, removed on unmount. The handler can change every render. */
export declare function useEvent<K extends keyof WindowEventMap>(target: Window | null | undefined, type: K, handler: (event: WindowEventMap[K]) => void, options?: ListenOptions): void;
export declare function useEvent<K extends keyof DocumentEventMap>(target: Document | null | undefined, type: K, handler: (event: DocumentEventMap[K]) => void, options?: ListenOptions): void;
export declare function useEvent<K extends keyof HTMLElementEventMap, T extends HTMLElement>(target: RefLike<T> | T | null | undefined, type: K, handler: (event: HTMLElementEventMap[K]) => void, options?: ListenOptions): void;