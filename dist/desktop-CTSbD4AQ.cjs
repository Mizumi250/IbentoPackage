// src/listen.ts
const PASSIVE_BY_DEFAULT = /* @__PURE__ */ new Set([
	"touchstart",
	"touchmove",
	"wheel",
	"mousewheel",
	"scroll"
]);
function listen(target, type, handler, options = {}) {
	if (options.signal?.aborted) return () => {};
	const opts = { ...options };
	if (opts.passive === void 0 && PASSIVE_BY_DEFAULT.has(type)) opts.passive = true;
	target.addEventListener(type, handler, opts);
	const off = () => target.removeEventListener(type, handler, { capture: opts.capture });
	opts.signal?.addEventListener("abort", off, { once: true });
	return off;
}
/** Event delegation: one listener on a root, called for events from elements matching a selector. */
function delegate(root, selector, type, handler, options) {
	return listen(root, type, (event) => {
		const from = event.target;
		const match = from && typeof from.closest === "function" ? from.closest(selector) : null;
		if (match && root.contains(match)) handler(event, match);
	}, options);
}
/** Wait until calls stop coming for `wait` ms. leading: run on the first call too. */
function debounce(fn, wait, options = {}) {
	const leading = options.leading ?? false;
	const trailing = options.trailing ?? true;
	let timer;
	let pending;
	const run = () => {
		const args = pending;
		pending = void 0;
		if (args) fn(...args);
	};
	const debounced = (...args) => {
		const first = timer === void 0;
		pending = args;
		if (timer !== void 0) clearTimeout(timer);
		timer = setTimeout(() => {
			timer = void 0;
			if (trailing) run();
			else pending = void 0;
		}, wait);
		if (first && leading) {
			pending = void 0;
			fn(...args);
		}
	};
	debounced.cancel = () => {
		if (timer !== void 0) clearTimeout(timer);
		timer = void 0;
		pending = void 0;
	};
	debounced.flush = () => {
		if (timer === void 0) return;
		clearTimeout(timer);
		timer = void 0;
		run();
	};
	return debounced;
}
/** Run at most once per `wait` ms. leading (default true): run on the first call; trailing (default true): run once more with the last arguments. */
function throttle(fn, wait, options = {}) {
	const leading = options.leading ?? true;
	const trailing = options.trailing ?? true;
	let lastCall;
	let timer;
	let pending;
	const invoke = (args) => {
		lastCall = Date.now();
		fn(...args);
	};
	const throttled = (...args) => {
		const now = Date.now();
		if (lastCall === void 0 && !leading) lastCall = now;
		const remaining = lastCall === void 0 ? 0 : wait - (now - lastCall);
		if (remaining <= 0) {
			if (timer !== void 0) clearTimeout(timer);
			timer = void 0;
			pending = void 0;
			invoke(args);
		} else if (trailing) {
			pending = args;
			if (timer === void 0) timer = setTimeout(() => {
				timer = void 0;
				const last = pending;
				pending = void 0;
				if (last) invoke(last);
			}, remaining);
		}
	};
	throttled.cancel = () => {
		if (timer !== void 0) clearTimeout(timer);
		timer = void 0;
		pending = void 0;
	};
	throttled.flush = () => {
		if (timer === void 0) return;
		clearTimeout(timer);
		timer = void 0;
		const last = pending;
		pending = void 0;
		if (last) invoke(last);
	};
	return throttled;
}
const navigatorOrUndefined = () => typeof navigator !== "undefined" ? navigator : void 0;
/** Is a vibration motor available? (Android browsers; iOS Safari has none.) */
function supportsHaptics() {
	return typeof navigatorOrUndefined()?.vibrate === "function";
}
/** A short tap of vibration. Returns false where the device or browser cannot do it. */
function haptic(pattern = 10) {
	const nav = navigatorOrUndefined();
	return typeof nav?.vibrate === "function" ? nav.vibrate(pattern) : false;
}
/** Does this device have a touch screen? */
function isTouchDevice() {
	if (typeof window !== "undefined" && "ontouchstart" in window) return true;
	return (navigatorOrUndefined()?.maxTouchPoints ?? 0) > 0;
}

// src/gestures.ts
const kindOf = (e) => e.pointerType === "touch" || e.pointerType === "pen" ? e.pointerType : "mouse";
const stampOf = (e) => typeof e.timeStamp === "number" && e.timeStamp > 0 ? e.timeStamp : performance.now();
const allowed = (e, types) => (types === void 0 || types.includes(kindOf(e))) && (e.pointerType !== "mouse" || e.button === 0);
const distance = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
function pointer(target, type, handler, signal) {
	return listen(target, type, (event) => handler(event), { signal });
}
function lockTouchAction(target, value) {
	const style = target.style;
	if (!style) return void 0;
	const previous = style.touchAction;
	style.touchAction = value;
	return () => {
		style.touchAction = previous;
	};
}
function swallowNextClick(target) {
	const off = listen(target, "click", (event) => {
		event.stopImmediatePropagation();
		event.preventDefault();
		off();
		clearTimeout(timer);
	}, { capture: true });
	const timer = setTimeout(off, 400);
}
/** Calls handler when the pointer goes down, moves mostly in a straight line past the threshold, and is released quickly. Returns the undo function. */
function onSwipe(target, handler, options = {}) {
	const threshold = options.threshold ?? 40;
	const maxDuration = options.maxDuration ?? 800;
	const minVelocity = options.minVelocity ?? .1;
	const wanted = options.directions ?? [
		"left",
		"right",
		"up",
		"down"
	];
	const horizontalOnly = wanted.every((d) => d === "left" || d === "right");
	const verticalOnly = wanted.every((d) => d === "up" || d === "down");
	const restore = options.touchAction === false ? void 0 : lockTouchAction(target, horizontalOnly ? "pan-y" : verticalOnly ? "pan-x" : "none");
	let start;
	const offs = [
		pointer(target, "pointerdown", (e) => {
			if (start) {
				start = void 0;
				return;
			}
			if (!allowed(e, options.pointerTypes)) return;
			start = {
				id: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				t: stampOf(e)
			};
		}, options.signal),
		pointer(target, "pointerup", (e) => {
			if (!start || e.pointerId !== start.id) return;
			const s = start;
			start = void 0;
			const dx = e.clientX - s.x;
			const dy = e.clientY - s.y;
			const duration = Math.max(stampOf(e) - s.t, 1);
			const horizontal = Math.abs(dx) >= Math.abs(dy);
			const major = horizontal ? Math.abs(dx) : Math.abs(dy);
			if (major < threshold || (horizontal ? Math.abs(dy) : Math.abs(dx)) > major * .75 || duration > maxDuration) return;
			const velocity = major / duration;
			if (velocity < minVelocity) return;
			const direction = horizontal ? dx > 0 ? "right" : "left" : dy > 0 ? "down" : "up";
			if (!wanted.includes(direction)) return;
			handler({
				direction,
				distance: major,
				velocity,
				duration,
				deltaX: dx,
				deltaY: dy,
				pointerType: kindOf(e),
				event: e
			});
		}, options.signal),
		pointer(target, "pointercancel", () => {
			start = void 0;
		}, options.signal)
	];
	return () => {
		offs.forEach((off) => off());
		restore?.();
	};
}
/** Calls handler once the pointer has been held in place for `delay` ms. Returns the undo function. */
function onLongPress(target, handler, options = {}) {
	const delay = options.delay ?? 500;
	const tolerance = options.moveTolerance ?? 10;
	const suppressClick = options.suppressClick ?? true;
	let press;
	const clear = () => {
		if (press) clearTimeout(press.timer);
		press = void 0;
	};
	const finish = (e) => {
		if (!press || e.pointerId !== press.id) return;
		const fired = press.fired;
		clear();
		if (fired && suppressClick) swallowNextClick(target);
	};
	const offs = [
		pointer(target, "pointerdown", (e) => {
			clear();
			if (!allowed(e, options.pointerTypes)) return;
			const p = {
				id: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				kind: kindOf(e),
				fired: false,
				timer: setTimeout(() => {
					p.fired = true;
					if (options.haptic) haptic(options.haptic === true ? 15 : options.haptic);
					handler({
						x: p.x,
						y: p.y,
						duration: delay,
						pointerType: p.kind,
						event: e
					});
				}, delay)
			};
			press = p;
		}, options.signal),
		pointer(target, "pointermove", (e) => {
			if (press && e.pointerId === press.id && !press.fired && distance(e.clientX, e.clientY, press.x, press.y) > tolerance) clear();
		}, options.signal),
		pointer(target, "pointerup", finish, options.signal),
		pointer(target, "pointercancel", finish, options.signal),
		listen(target, "contextmenu", (event) => {
			if (press && press.kind !== "mouse") event.preventDefault();
		}, { signal: options.signal })
	];
	return () => {
		offs.forEach((off) => off());
		clear();
	};
}
/** Calls handler on two quick taps (or clicks) in nearly the same place. Returns the undo function. */
function onDoubleTap(target, handler, options = {}) {
	const maxDelay = options.maxDelay ?? 300;
	const maxDistance = options.maxDistance ?? 30;
	const maxTapDuration = options.maxTapDuration ?? 250;
	const tolerance = options.moveTolerance ?? 10;
	let down;
	let last;
	const offs = [
		pointer(target, "pointerdown", (e) => {
			if (!allowed(e, options.pointerTypes)) return;
			down = {
				id: e.pointerId,
				x: e.clientX,
				y: e.clientY,
				t: stampOf(e)
			};
		}, options.signal),
		pointer(target, "pointerup", (e) => {
			if (!down || e.pointerId !== down.id) return;
			const d = down;
			down = void 0;
			const t = stampOf(e);
			if (t - d.t > maxTapDuration || distance(e.clientX, e.clientY, d.x, d.y) > tolerance) {
				last = void 0;
				return;
			}
			if (last && t - last.t <= maxDelay && distance(e.clientX, e.clientY, last.x, last.y) <= maxDistance) {
				last = void 0;
				handler({
					x: e.clientX,
					y: e.clientY,
					pointerType: kindOf(e),
					event: e
				});
			} else last = {
				x: e.clientX,
				y: e.clientY,
				t
			};
		}, options.signal),
		pointer(target, "pointercancel", () => {
			down = void 0;
		}, options.signal)
	];
	return () => offs.forEach((off) => off());
}
/** Two-finger pinch (and ctrl + wheel on desktop). Returns the undo function. */
function onPinch(target, handler, options = {}) {
	const types = options.pointerTypes ?? ["touch", "pen"];
	const captureWheel = options.captureWheel ?? true;
	const wheelSpeed = options.wheelSpeed ?? .01;
	const pointers = /* @__PURE__ */ new Map();
	let pinching;
	let wheel;
	const pair = () => {
		const [a, b] = [...pointers.values()];
		return [a, b];
	};
	const centerOf = () => {
		const [a, b] = pair();
		return {
			x: (a.x + b.x) / 2,
			y: (a.y + b.y) / 2
		};
	};
	const offs = [
		pointer(target, "pointerdown", (e) => {
			if (!allowed(e, types)) return;
			pointers.set(e.pointerId, {
				x: e.clientX,
				y: e.clientY
			});
			if (pointers.size === 2) {
				const [a, b] = pair();
				pinching = {
					start: Math.max(distance(a.x, a.y, b.x, b.y), 1),
					scale: 1
				};
				handler({
					phase: "start",
					scale: 1,
					delta: 1,
					center: centerOf(),
					source: "pointers",
					event: e
				});
			}
		}, options.signal),
		pointer(target, "pointermove", (e) => {
			const p = pointers.get(e.pointerId);
			if (!p) return;
			p.x = e.clientX;
			p.y = e.clientY;
			if (!pinching || pointers.size < 2) return;
			const [a, b] = pair();
			const scale = distance(a.x, a.y, b.x, b.y) / pinching.start;
			const delta = scale / pinching.scale;
			pinching.scale = scale;
			handler({
				phase: "change",
				scale,
				delta,
				center: centerOf(),
				source: "pointers",
				event: e
			});
		}, options.signal),
		...["pointerup", "pointercancel"].map((type) => pointer(target, type, (e) => {
			if (!pointers.delete(e.pointerId)) return;
			if (pinching && pointers.size < 2) {
				const scale = pinching.scale;
				pinching = void 0;
				handler({
					phase: "end",
					scale,
					delta: 1,
					center: {
						x: e.clientX,
						y: e.clientY
					},
					source: "pointers",
					event: e
				});
			}
		}, options.signal)),
		listen(target, "wheel", (event) => {
			const e = event;
			if (!e.ctrlKey) return;
			if (captureWheel) e.preventDefault();
			const factor = Math.exp(-e.deltaY * wheelSpeed);
			const center = {
				x: e.clientX,
				y: e.clientY
			};
			if (!wheel) {
				wheel = {
					scale: 1,
					timer: setTimeout(() => void 0, 0)
				};
				handler({
					phase: "start",
					scale: 1,
					delta: 1,
					center,
					source: "wheel",
					event: e
				});
			}
			clearTimeout(wheel.timer);
			wheel.scale *= factor;
			handler({
				phase: "change",
				scale: wheel.scale,
				delta: factor,
				center,
				source: "wheel",
				event: e
			});
			wheel.timer = setTimeout(() => {
				const done = wheel;
				wheel = void 0;
				if (done) handler({
					phase: "end",
					scale: done.scale,
					delta: 1,
					center,
					source: "wheel",
					event: e
				});
			}, 150);
		}, {
			passive: !captureWheel,
			signal: options.signal
		})
	];
	return () => {
		offs.forEach((off) => off());
		if (wheel) clearTimeout(wheel.timer);
	};
}
/** For a scroll container: pulling down from the very top and releasing calls handler. If it returns a promise, progress stays at 1 until it settles. */
function onPullToRefresh(target, handler, options = {}) {
	const threshold = options.threshold ?? 70;
	const maxPull = options.maxPull ?? threshold * 2;
	const types = options.pointerTypes ?? ["touch", "pen"];
	let pull;
	const progress = (value, dist) => options.onProgress?.(value, dist);
	const atTop = () => (target.scrollTop ?? 0) <= 0;
	const end = (e) => {
		if (!pull || e.pointerId !== pull.id) return;
		const done = pull.dist >= threshold;
		pull = void 0;
		if (!done) {
			progress(0, 0);
			return;
		}
		progress(1, threshold);
		const settle = () => progress(0, 0);
		Promise.resolve(handler()).then(settle, settle);
	};
	const offs = [
		pointer(target, "pointerdown", (e) => {
			if (!allowed(e, types) || !atTop()) return;
			pull = {
				id: e.pointerId,
				startY: e.clientY,
				dist: 0
			};
		}, options.signal),
		pointer(target, "pointermove", (e) => {
			if (!pull || e.pointerId !== pull.id) return;
			const dy = e.clientY - pull.startY;
			if (!atTop() || dy <= 0) {
				if (pull.dist > 0) {
					pull.dist = 0;
					progress(0, 0);
				}
				return;
			}
			pull.dist = Math.min(dy, maxPull);
			progress(Math.min(pull.dist / threshold, 1), pull.dist);
		}, options.signal),
		pointer(target, "pointerup", end, options.signal),
		pointer(target, "pointercancel", (e) => {
			if (pull && e.pointerId === pull.id) {
				pull = void 0;
				progress(0, 0);
			}
		}, options.signal)
	];
	return () => offs.forEach((off) => off());
}
/** One handler for "open the menu": a right click with a mouse, a long press with a finger. The browser's own menu is suppressed. */
function onContext(target, handler, options = {}) {
	let lastLongPress = -1e400;
	const offLong = onLongPress(target, (press) => {
		lastLongPress = Date.now();
		handler({
			x: press.x,
			y: press.y,
			source: "longpress",
			event: press.event
		});
	}, {
		delay: options.longPressDelay,
		pointerTypes: ["touch", "pen"],
		haptic: options.haptic,
		signal: options.signal
	});
	const offMenu = listen(target, "contextmenu", (event) => {
		event.preventDefault();
		if (Date.now() - lastLongPress < 1e3) return;
		const e = event;
		handler({
			x: e.clientX,
			y: e.clientY,
			source: "contextmenu",
			event
		});
	}, { signal: options.signal });
	return () => {
		offLong();
		offMenu();
	};
}

// src/desktop.ts
const KEY_ALIASES = {
	esc: "escape",
	space: " ",
	spacebar: " ",
	plus: "+",
	up: "arrowup",
	down: "arrowdown",
	left: "arrowleft",
	right: "arrowright",
	del: "delete",
	return: "enter",
	ins: "insert",
	pgup: "pageup",
	pgdn: "pagedown"
};
/** macOS and iOS, where "mod" means the Command key instead of Control. */
function isApplePlatform() {
	const nav = typeof navigator !== "undefined" ? navigator : void 0;
	return /Mac|iPhone|iPad|iPod/i.test(nav?.platform ?? "") || /Mac OS|iPhone|iPad/i.test(nav?.userAgent ?? "");
}
/**
* "ctrl+shift+k" is one step; "g i" is a sequence of two. Modifiers: ctrl, shift, alt (option), meta (cmd), and
* mod (cmd on Apple, ctrl elsewhere). Keys are event.key names in lowercase, with aliases (esc, space, plus, up, down...).
*/
function parseHotkey(combo, apple = isApplePlatform()) {
	const steps = combo.trim().split(/\s+/).filter(Boolean).map((part) => {
		const step = {
			key: "",
			ctrl: false,
			shift: false,
			alt: false,
			meta: false
		};
		for (const raw of part.split("+")) {
			const token = raw.toLowerCase();
			if (token === "ctrl" || token === "control") step.ctrl = true;
			else if (token === "shift") step.shift = true;
			else if (token === "alt" || token === "option" || token === "opt") step.alt = true;
			else if (token === "meta" || token === "cmd" || token === "command" || token === "super" || token === "win") step.meta = true;
			else if (token === "mod") {
				if (apple) step.meta = true;
				else step.ctrl = true;
			} else if (token === "") throw new Error(`Invalid hotkey "${combo}": use "plus" for the + key`);
			else if (step.key !== "") throw new Error(`Invalid hotkey "${combo}": more than one key in "${part}"`);
			else step.key = KEY_ALIASES[token] ?? token;
		}
		if (step.key === "") throw new Error(`Invalid hotkey "${combo}": "${part}" has no key`);
		return step;
	});
	if (steps.length === 0) throw new Error("Invalid hotkey: empty");
	return steps;
}
function codeMatches(code, key) {
	if (!code || key.length !== 1) return false;
	if (/[a-z]/.test(key)) return code === `Key${key.toUpperCase()}`;
	if (/[0-9]/.test(key)) return code === `Digit${key}` || code === `Numpad${key}`;
	return false;
}
function matches(e, step) {
	if (e.ctrlKey !== step.ctrl || e.shiftKey !== step.shift || e.altKey !== step.alt || e.metaKey !== step.meta) return false;
	return (e.key ?? "").toLowerCase() === step.key || codeMatches(e.code, step.key);
}
function isEditable(target) {
	const el = target;
	if (!el || typeof el.tagName !== "string") return false;
	const tag = el.tagName.toUpperCase();
	return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable === true;
}
/** Calls handler(event, combo) when a shortcut (or one of several, or a sequence) is pressed. Returns the undo function. */
function onHotkey(combos, handler, options = {}) {
	const target = options.target ?? (typeof document !== "undefined" ? document : void 0);
	if (!target) return () => {};
	const preventDefault = options.preventDefault ?? true;
	const ignoreInputs = options.ignoreInputs ?? true;
	const timeout = options.sequenceTimeout ?? 1e3;
	const compiled = (typeof combos === "string" ? [combos] : [...combos]).map((combo) => ({
		combo,
		steps: parseHotkey(combo)
	}));
	const progress = /* @__PURE__ */ new Map();
	let timer;
	const off = listen(target, options.event ?? "keydown", (event) => {
		const e = event;
		if (e.isComposing) return;
		const typing = ignoreInputs && isEditable(e.target);
		const fits = (step) => !(typing && !step.ctrl && !step.meta && !step.alt) && matches(e, step);
		let advanced = false;
		for (const entry of compiled) {
			let index = progress.get(entry.combo) ?? 0;
			if (!fits(entry.steps[index])) {
				progress.delete(entry.combo);
				index = 0;
				if (!fits(entry.steps[0])) continue;
			}
			if (index + 1 === entry.steps.length) {
				progress.delete(entry.combo);
				if (preventDefault) e.preventDefault();
				handler(e, entry.combo);
			} else {
				progress.set(entry.combo, index + 1);
				advanced = true;
			}
		}
		if (timer !== void 0) clearTimeout(timer);
		timer = advanced ? setTimeout(() => progress.clear(), timeout) : void 0;
	}, { signal: options.signal });
	return () => {
		off();
		if (timer !== void 0) clearTimeout(timer);
	};
}
/** Calls handler for a press outside the given element(s): close a menu, a popover, a dialog. Returns the undo function. */
function onOutsideClick(inside, handler, options = {}) {
	const target = options.target ?? (typeof document !== "undefined" ? document : void 0);
	if (!target) return () => {};
	const resolve = () => {
		const value = typeof inside === "function" ? inside() : inside;
		return [].concat(value).filter(Boolean);
	};
	const offs = (options.events ?? ["pointerdown"]).map((type) => listen(target, type, (event) => {
		const path = typeof event.composedPath === "function" ? event.composedPath() : [];
		const from = event.target;
		if (!resolve().some((el) => path.includes(el) || from !== null && typeof el.contains === "function" && el.contains(from))) handler(event);
	}, { signal: options.signal }));
	return () => offs.forEach((off) => off());
}
/** Does this file match an accept list of MIME types, wildcards and extensions? */
function acceptsFile(file, accept) {
	if (accept.length === 0) return true;
	const name = file.name.toLowerCase();
	const type = file.type.toLowerCase();
	return accept.some((rule) => {
		const r = rule.trim().toLowerCase();
		if (r.startsWith(".")) return name.endsWith(r);
		if (r.endsWith("/*")) return type.startsWith(r.slice(0, -1));
		return type === r;
	});
}
const hasFiles = (e) => Array.from(e.dataTransfer?.types ?? []).includes("Files");
/** Make an element a drop zone for files from the desktop. Returns the undo function. */
function onFileDrop(target, handler, options = {}) {
	const accept = options.accept ?? [];
	const multiple = options.multiple ?? true;
	let depth = 0;
	const setActive = (active) => options.onDragChange?.(active);
	const offs = [
		listen(target, "dragenter", (event) => {
			const e = event;
			if (!hasFiles(e)) return;
			e.preventDefault();
			depth += 1;
			if (depth === 1) setActive(true);
		}, { signal: options.signal }),
		listen(target, "dragover", (event) => {
			const e = event;
			if (!hasFiles(e)) return;
			e.preventDefault();
			if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
		}, { signal: options.signal }),
		listen(target, "dragleave", (event) => {
			if (!hasFiles(event) || depth === 0) return;
			depth -= 1;
			if (depth === 0) setActive(false);
		}, { signal: options.signal }),
		listen(target, "drop", (event) => {
			const e = event;
			if (!hasFiles(e)) return;
			e.preventDefault();
			const wasActive = depth > 0;
			depth = 0;
			if (wasActive) setActive(false);
			const all = Array.from(e.dataTransfer?.files ?? []);
			const files = all.filter((file) => acceptsFile(file, accept));
			const rejected = all.filter((file) => !acceptsFile(file, accept));
			const kept = multiple ? files : files.slice(0, 1);
			if (kept.length > 0 || rejected.length > 0) handler({
				files: kept,
				rejected: multiple ? rejected : [...rejected, ...files.slice(1)],
				event: e
			});
		}, { signal: options.signal })
	];
	return () => offs.forEach((off) => off());
}

Object.defineProperty(exports, "acceptsFile", {
  enumerable: true,
  get: function () {
    return acceptsFile;
  }
});
Object.defineProperty(exports, "debounce", {
  enumerable: true,
  get: function () {
    return debounce;
  }
});
Object.defineProperty(exports, "delegate", {
  enumerable: true,
  get: function () {
    return delegate;
  }
});
Object.defineProperty(exports, "haptic", {
  enumerable: true,
  get: function () {
    return haptic;
  }
});
Object.defineProperty(exports, "isApplePlatform", {
  enumerable: true,
  get: function () {
    return isApplePlatform;
  }
});
Object.defineProperty(exports, "isTouchDevice", {
  enumerable: true,
  get: function () {
    return isTouchDevice;
  }
});
Object.defineProperty(exports, "listen", {
  enumerable: true,
  get: function () {
    return listen;
  }
});
Object.defineProperty(exports, "onContext", {
  enumerable: true,
  get: function () {
    return onContext;
  }
});
Object.defineProperty(exports, "onDoubleTap", {
  enumerable: true,
  get: function () {
    return onDoubleTap;
  }
});
Object.defineProperty(exports, "onFileDrop", {
  enumerable: true,
  get: function () {
    return onFileDrop;
  }
});
Object.defineProperty(exports, "onHotkey", {
  enumerable: true,
  get: function () {
    return onHotkey;
  }
});
Object.defineProperty(exports, "onLongPress", {
  enumerable: true,
  get: function () {
    return onLongPress;
  }
});
Object.defineProperty(exports, "onOutsideClick", {
  enumerable: true,
  get: function () {
    return onOutsideClick;
  }
});
Object.defineProperty(exports, "onPinch", {
  enumerable: true,
  get: function () {
    return onPinch;
  }
});
Object.defineProperty(exports, "onPullToRefresh", {
  enumerable: true,
  get: function () {
    return onPullToRefresh;
  }
});
Object.defineProperty(exports, "onSwipe", {
  enumerable: true,
  get: function () {
    return onSwipe;
  }
});
Object.defineProperty(exports, "parseHotkey", {
  enumerable: true,
  get: function () {
    return parseHotkey;
  }
});
Object.defineProperty(exports, "supportsHaptics", {
  enumerable: true,
  get: function () {
    return supportsHaptics;
  }
});
Object.defineProperty(exports, "throttle", {
  enumerable: true,
  get: function () {
    return throttle;
  }
});