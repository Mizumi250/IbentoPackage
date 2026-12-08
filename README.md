# ibento イベント

Mobile and desktop behaviors for the web: swipe, long press, double tap, pinch, pull to refresh, right click or long press, keyboard shortcuts, file drop, haptics. Plain DOM events underneath, no dependencies, with React hooks on top.

```sh
npm install @mizumi250/ibento
```

## Quick look

```ts
import { onSwipe, onLongPress, onHotkey, onFileDrop } from '@mizumi250/ibento'

const stop = onSwipe(card, s => console.log(s.direction, s.velocity))   // returns an undo function
onLongPress(button, () => openMenu(), { haptic: true })
onHotkey('mod+k', () => openPalette())                                  // mod = Cmd on a Mac, Ctrl elsewhere
onFileDrop(zone, ({ files }) => upload(files), { accept: ['image/*', '.csv'] })
```

```tsx
import { useSwipe, useHotkey, useFileDrop } from '@mizumi250/ibento/react'

function Card() {
  const ref = useRef<HTMLDivElement>(null)
  useSwipe(ref, s => s.direction === 'left' && dismiss())
  useHotkey('g i', () => goToInbox())
  const over = useFileDrop(ref, ({ files }) => upload(files))
  return <div ref={ref}>{over ? 'drop it' : 'card'}</div>
}
```

## What is in it

| Function | React hook | What it does |
|---|---|---|
| `onSwipe(el, fn, opts)` | `useSwipe` | Left, right, up, down with distance and velocity; ignores diagonals, slow drags and a second finger. |
| `onLongPress(el, fn, opts)` | `useLongPress` | Fires after a hold, cancels on movement, keeps the phone's own menu away, swallows the release click, optional vibration. |
| `onDoubleTap(el, fn, opts)` | `useDoubleTap` | Two quick taps or clicks, in nearly the same place. |
| `onPinch(el, fn, opts)` | `usePinch` | Two fingers, or ctrl + wheel (a trackpad pinch) on desktop, with scale and a per-event factor. |
| `onPullToRefresh(el, fn, opts)` | `usePullToRefresh` | Pull down from the top of a scroll container; progress callback; waits for your promise. |
| `onContext(el, fn, opts)` | `useContextAction` | One handler for right click (desktop) and long press (phone). |
| `onHotkey(combos, fn, opts)` | `useHotkey` | `ctrl+shift+k`, `mod+s`, sequences like `g i`; skips plain keys while typing; works on other layouts. |
| `onOutsideClick(el, fn, opts)` | `useOutsideClick` | Press outside one or more elements: close a menu or popover. |
| `onFileDrop(el, fn, opts)` | `useFileDrop` | Drop zone for desktop files, with an accept filter and a drag state. |
| `listen`, `delegate` | `useEvent` | `addEventListener` that returns its undo, takes an `AbortSignal`, passive by default for scroll and touch; delegation. |
| `debounce`, `throttle` | | With `cancel` and `flush`. |
| `haptic`, `supportsHaptics`, `isTouchDevice` | | Vibration where the browser has it (Android; iOS Safari does not). |

Every `on...` function returns its own undo function. Hooks re-use the latest handler, so an inline arrow function does not re-subscribe on every render. React is an optional peer dependency: you only need it for `@mizumi250/ibento/react`.

## Try it in a browser

The published package does not include the demo; the build folder does (`demo/index.html`). Serve the build folder and open the page, on this computer or on a phone on the same network:

```sh
cd projects/package/ibento/ibento/npm
npx serve .            # then open http://localhost:3000/demo/index.html  (or http://<your-ip>:3000/demo/index.html on a phone)
```

## Limits

- Pointer Events: every current browser has them. Pinch and swipe depend on the browser leaving the touch to you, so ibento sets `touch-action` on the element for swipes.
- iOS Safari has no vibration API: `haptic()` returns false there.
- `onHotkey` cannot override shortcuts the browser reserves (ctrl+t, ctrl+w, cmd+q).
