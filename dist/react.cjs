Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
let react = require("react");
const require_desktop = require("./desktop-CTSbD4AQ.cjs");

// src/react.ts
function useLatest(value) {
	const ref = (0, react.useRef)(value);
	ref.current = value;
	return ref;
}
const keyOf = (options) => JSON.stringify(options ?? {}, (_name, value) => typeof value === "function" || typeof AbortSignal !== "undefined" && value instanceof AbortSignal ? void 0 : value);
function useSwipe(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		return el ? require_desktop.onSwipe(el, (swipe) => latest.current(swipe), options) : void 0;
	}, [ref, key]);
}
function useLongPress(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		return el ? require_desktop.onLongPress(el, (press) => latest.current(press), options) : void 0;
	}, [ref, key]);
}
function useDoubleTap(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		return el ? require_desktop.onDoubleTap(el, (tap) => latest.current(tap), options) : void 0;
	}, [ref, key]);
}
function usePinch(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		return el ? require_desktop.onPinch(el, (pinch) => latest.current(pinch), options) : void 0;
	}, [ref, key]);
}
function usePullToRefresh(ref, handler, options) {
	const latest = useLatest(handler);
	const latestOptions = useLatest(options);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		return el ? require_desktop.onPullToRefresh(el, () => latest.current(), {
			...options,
			onProgress: (progress, distance) => latestOptions.current?.onProgress?.(progress, distance)
		}) : void 0;
	}, [ref, key]);
}
function useContextAction(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		return el ? require_desktop.onContext(el, (context) => latest.current(context), options) : void 0;
	}, [ref, key]);
}
/** Keyboard shortcuts: useHotkey('mod+k', open), useHotkey(['g i', 'ctrl+/'], handler). */
function useHotkey(combos, handler, options) {
	const latest = useLatest(handler);
	const key = `${typeof combos === "string" ? combos : combos.join("|")}${keyOf(options)}`;
	(0, react.useEffect)(() => require_desktop.onHotkey(combos, (event, combo) => latest.current(event, combo), options), [key]);
}
/** Calls handler for a press outside the element(s) the refs point to. */
function useOutsideClick(refs, handler, options) {
	const latest = useLatest(handler);
	const latestRefs = useLatest(refs);
	const key = keyOf(options);
	(0, react.useEffect)(() => require_desktop.onOutsideClick(() => [].concat(latestRefs.current).map((r) => r.current), (event) => latest.current(event), options), [key]);
}
/** Makes the element a file drop zone. Returns true while a file is being dragged over it. */
function useFileDrop(ref, handler, options) {
	const [dragging, setDragging] = (0, react.useState)(false);
	const latest = useLatest(handler);
	const latestOptions = useLatest(options);
	const key = keyOf(options);
	(0, react.useEffect)(() => {
		const el = ref.current;
		if (!el) return void 0;
		return require_desktop.onFileDrop(el, (drop) => latest.current(drop), {
			...options,
			onDragChange: (active) => {
				setDragging(active);
				latestOptions.current?.onDragChange?.(active);
			}
		});
	}, [ref, key]);
	return dragging;
}
function useEvent(target, type, handler, options) {
	const latest = useLatest(handler);
	const key = `${type}${keyOf(options)}`;
	(0, react.useEffect)(() => {
		const resolved = target && typeof target === "object" && "current" in target && typeof target.addEventListener !== "function" ? target.current : target;
		return resolved ? require_desktop.listen(resolved, type, (event) => latest.current(event), options) : void 0;
	}, [target, key]);
}

exports.useContextAction = useContextAction;
exports.useDoubleTap = useDoubleTap;
exports.useEvent = useEvent;
exports.useFileDrop = useFileDrop;
exports.useHotkey = useHotkey;
exports.useLongPress = useLongPress;
exports.useOutsideClick = useOutsideClick;
exports.usePinch = usePinch;
exports.usePullToRefresh = usePullToRefresh;
exports.useSwipe = useSwipe;