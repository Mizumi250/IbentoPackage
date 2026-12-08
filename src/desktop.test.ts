import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import { acceptsFile, onFileDrop, onHotkey, onOutsideClick, parseHotkey } from './desktop.ts'
import { FakeElement, fileOf, fire, key } from './test-helpers.ts'

test('parseHotkey: modifiers, aliases, mod on each platform, and clear errors', () => {
  assert.deepEqual(parseHotkey('ctrl+shift+K', false), [{ key: 'k', ctrl: true, shift: true, alt: false, meta: false }])
  assert.deepEqual(parseHotkey('mod+s', true), [{ key: 's', ctrl: false, shift: false, alt: false, meta: true }])
  assert.deepEqual(parseHotkey('mod+s', false), [{ key: 's', ctrl: true, shift: false, alt: false, meta: false }])
  assert.deepEqual(parseHotkey('esc').map(s => s.key), ['escape'])
  assert.deepEqual(parseHotkey('g i').map(s => s.key), ['g', 'i'])
  assert.deepEqual(parseHotkey('ctrl+plus').map(s => s.key), ['+'])
  assert.throws(() => parseHotkey('ctrl+'), /use "plus"/)
  assert.throws(() => parseHotkey('ctrl+a+b'), /more than one key/)
  assert.throws(() => parseHotkey('ctrl'), /has no key/)
  assert.throws(() => parseHotkey('   '), /empty/)
})

test('hotkey: matches exact modifiers, prevents default, passes the combo, and undoes', () => {
  const target = new FakeElement()
  const seen: string[] = []
  const off = onHotkey(['ctrl+k', 'shift+/'], (_e, combo) => seen.push(combo), { target })
  assert.equal(key(target, { key: 'k', ctrl: true }).defaultPrevented, true)
  key(target, { key: 'k', ctrl: true, shift: true })       // extra modifier: no match
  key(target, { key: 'k' })                                // missing modifier: no match
  key(target, { key: '?', code: 'Slash', shift: true })    // "/" with shift reports "?": not shift+/ by key
  key(target, { key: '/', shift: true })
  assert.deepEqual(seen, ['ctrl+k', 'shift+/'])
  off()
  key(target, { key: 'k', ctrl: true })
  assert.equal(seen.length, 2)
})

test('hotkey: letters match by physical key, so a layout change or alt on a Mac still works', () => {
  const target = new FakeElement()
  let calls = 0
  onHotkey('alt+s', () => { calls++ }, { target })
  key(target, { key: 'ß', code: 'KeyS', alt: true })
  assert.equal(calls, 1)
})

test('hotkey: plain shortcuts are ignored while typing, shortcuts with ctrl are not', () => {
  const target = new FakeElement()
  const typing = { tagName: 'INPUT' }
  const seen: string[] = []
  onHotkey(['g', 'ctrl+k'], (_e, combo) => seen.push(combo), { target })
  key(target, { key: 'g', target: typing })
  key(target, { key: 'k', ctrl: true, target: typing })
  key(target, { key: 'g' })
  assert.deepEqual(seen, ['ctrl+k', 'g'])
  const loose: string[] = []
  onHotkey('h', (_e, c) => loose.push(c), { target, ignoreInputs: false })
  key(target, { key: 'h', target: typing })
  assert.deepEqual(loose, ['h'])
})

test('hotkey: sequences like "g i", a wrong key restarts, and a pause resets', () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  try {
    const target = new FakeElement()
    let calls = 0
    onHotkey('g i', () => { calls++ }, { target, sequenceTimeout: 500 })
    key(target, { key: 'g' }); key(target, { key: 'i' })
    assert.equal(calls, 1)
    key(target, { key: 'g' }); key(target, { key: 'x' }); key(target, { key: 'i' })
    assert.equal(calls, 1)
    key(target, { key: 'g' }); key(target, { key: 'g' }); key(target, { key: 'i' })      // a wrong key that restarts the sequence
    assert.equal(calls, 2)
    key(target, { key: 'g' }); mock.timers.tick(600); key(target, { key: 'i' })
    assert.equal(calls, 2)
  } finally { mock.timers.reset() }
})

test('hotkey: keyup, composition, and a missing document', () => {
  const target = new FakeElement()
  const seen: string[] = []
  onHotkey('a', (_e, c) => seen.push(c), { target, event: 'keyup' })
  key(target, { key: 'a' })
  key(target, { key: 'a' }, 'keyup')
  assert.deepEqual(seen, ['a'])
  const composing = new FakeElement()
  onHotkey('a', () => seen.push('composing'), { target: composing })
  fire(composing, 'keydown', { key: 'a', isComposing: true, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false })
  assert.deepEqual(seen, ['a'])
  assert.equal(typeof onHotkey('a', () => {}), 'function')       // no document here: a harmless undo function
})

test('outside click: presses inside are ignored, outside ones are reported, refs resolve lazily', () => {
  const doc = new FakeElement()
  const inside = { contains: (n: unknown) => n === child || n === inside }
  const child = {}
  const stranger = {}
  const seen: unknown[] = []
  const off = onOutsideClick(() => [inside as never, null], e => seen.push(e.target), { target: doc })
  fire(doc, 'pointerdown', { target: child })
  fire(doc, 'pointerdown', { target: stranger })
  assert.deepEqual(seen, [stranger])
  off()
  fire(doc, 'pointerdown', { target: stranger })
  assert.equal(seen.length, 1)
  const more: unknown[] = []
  onOutsideClick(inside as never, e => more.push(e.type), { target: doc, events: ['pointerdown', 'focusin'] })
  fire(doc, 'focusin', { target: stranger })
  assert.deepEqual(more, ['focusin'])
})

test('acceptsFile: mime types, wildcards and extensions, case-insensitive', () => {
  assert.equal(acceptsFile(fileOf('a.png', 'image/png'), ['image/*']), true)
  assert.equal(acceptsFile(fileOf('a.png', 'image/png'), ['image/png']), true)
  assert.equal(acceptsFile(fileOf('a.PNG', ''), ['.png']), true)
  assert.equal(acceptsFile(fileOf('a.txt', 'text/plain'), ['image/*', '.png']), false)
  assert.equal(acceptsFile(fileOf('a.txt', 'text/plain'), []), true)
})

const dragEvent = (files: Array<{ name: string; type: string }>): Record<string, unknown> => ({ dataTransfer: { types: ['Files'], files, dropEffect: 'none' } })

test('file drop: drag state, accepted and rejected files, one drop handler call', () => {
  const zone = new FakeElement()
  const states: boolean[] = []
  const drops: Array<{ files: string[]; rejected: string[] }> = []
  onFileDrop(zone, d => drops.push({ files: d.files.map(f => f.name), rejected: d.rejected.map(f => f.name) }), { accept: ['image/*', '.csv'], onDragChange: a => states.push(a) })
  assert.equal(fire(zone, 'dragenter', dragEvent([])).defaultPrevented, true)
  fire(zone, 'dragenter', dragEvent([]))                     // entering a child: still one "active"
  const over = fire(zone, 'dragover', dragEvent([]))
  assert.equal(over.defaultPrevented, true)
  fire(zone, 'dragleave', dragEvent([]))
  fire(zone, 'dragleave', dragEvent([]))
  fire(zone, 'dragenter', dragEvent([]))
  fire(zone, 'drop', dragEvent([{ name: 'a.png', type: 'image/png' }, { name: 'b.exe', type: '' }, { name: 'c.csv', type: '' }]))
  assert.deepEqual(states, [true, false, true, false])
  assert.deepEqual(drops, [{ files: ['a.png', 'c.csv'], rejected: ['b.exe'] }])
})

test('file drop: ignores drags that carry no files, and multiple: false keeps the first', () => {
  const zone = new FakeElement()
  const drops: string[][] = []
  onFileDrop(zone, d => drops.push(d.files.map(f => f.name)), { multiple: false })
  assert.equal(fire(zone, 'dragenter', { dataTransfer: { types: ['text/plain'], files: [] } }).defaultPrevented, false)
  assert.equal(fire(zone, 'drop', { dataTransfer: { types: ['text/plain'], files: [] } }).defaultPrevented, false)
  fire(zone, 'drop', dragEvent([{ name: 'a.txt', type: '' }, { name: 'b.txt', type: '' }]))
  assert.deepEqual(drops, [['a.txt']])
})
