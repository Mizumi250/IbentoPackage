import { useEffect, useRef, useState } from "react";
import { _ as listen, a as onOutsideClick, c as onDoubleTap, d as onPullToRefresh, f as onSwipe, i as onHotkey, l as onLongPress, r as onFileDrop, s as onContext, u as onPinch } from "./desktop-Camix0Hn.mjs";

// src/react.ts
function useLatest(value) {
	const ref = useRef(value);
	ref.current = value;
	return ref;
}
const keyOf = (options) => JSON.stringify(options ?? {}, (_name, value) => typeof value === "function" || typeof AbortSignal !== "undefined" && value instanceof AbortSignal ? void 0 : value);
function useSwipe(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		return el ? onSwipe(el, (swipe) => latest.current(swipe), options) : void 0;
	}, [ref, key]);
}
function useLongPress(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		return el ? onLongPress(el, (press) => latest.current(press), options) : void 0;
	}, [ref, key]);
}
function useDoubleTap(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		return el ? onDoubleTap(el, (tap) => latest.current(tap), options) : void 0;
	}, [ref, key]);
}
function usePinch(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		return el ? onPinch(el, (pinch) => latest.current(pinch), options) : void 0;
	}, [ref, key]);
}
function usePullToRefresh(ref, handler, options) {
	const latest = useLatest(handler);
	const latestOptions = useLatest(options);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		return el ? onPullToRefresh(el, () => latest.current(), {
			...options,
			onProgress: (progress, distance) => latestOptions.current?.onProgress?.(progress, distance)
		}) : void 0;
	}, [ref, key]);
}
function useContextAction(ref, handler, options) {
	const latest = useLatest(handler);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		return el ? onContext(el, (context) => latest.current(context), options) : void 0;
	}, [ref, key]);
}
/** Keyboard shortcuts: useHotkey('mod+k', open), useHotkey(['g i', 'ctrl+/'], handler). */
function useHotkey(combos, handler, options) {
	const latest = useLatest(handler);
	const key = `${typeof combos === "string" ? combos : combos.join("|")}${keyOf(options)}`;
	useEffect(() => onHotkey(combos, (event, combo) => latest.current(event, combo), options), [key]);
}
/** Calls handler for a press outside the element(s) the refs point to. */
function useOutsideClick(refs, handler, options) {
	const latest = useLatest(handler);
	const latestRefs = useLatest(refs);
	const key = keyOf(options);
	useEffect(() => onOutsideClick(() => [].concat(latestRefs.current).map((r) => r.current), (event) => latest.current(event), options), [key]);
}
/** Makes the element a file drop zone. Returns true while a file is being dragged over it. */
function useFileDrop(ref, handler, options) {
	const [dragging, setDragging] = useState(false);
	const latest = useLatest(handler);
	const latestOptions = useLatest(options);
	const key = keyOf(options);
	useEffect(() => {
		const el = ref.current;
		if (!el) return void 0;
		return onFileDrop(el, (drop) => latest.current(drop), {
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
	useEffect(() => {
		const resolved = target && typeof target === "object" && "current" in target && typeof target.addEventListener !== "function" ? target.current : target;
		return resolved ? listen(resolved, type, (event) => latest.current(event), options) : void 0;
	}, [target, key]);
}

export { useContextAction, useDoubleTap, useEvent, useFileDrop, useHotkey, useLongPress, useOutsideClick, usePinch, usePullToRefresh, useSwipe };