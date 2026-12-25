// Keys and touch controls -> input bits, seen from the screen; turn() makes them court directions.
import {LEFT, RIGHT, UP, DOWN, SOFT, DRIVE, LOB, RUN} from './sim.js';
const held = new Set(), touch = {bits: 0}, ONE = {ArrowLeft: LEFT, ArrowRight: RIGHT, ArrowUp: UP, ArrowDown: DOWN, KeyS: SOFT, KeyD: DRIVE, KeyA: LOB, Space: RUN, ShiftLeft: RUN, ShiftRight: RUN};
const P1 = {KeyA: LEFT, KeyD: RIGHT, KeyW: UP, KeyS: DOWN, KeyF: SOFT, KeyG: DRIVE, KeyH: LOB, ShiftLeft: RUN}, P2 = {ArrowLeft: LEFT, ArrowRight: RIGHT, ArrowUp: UP, ArrowDown: DOWN, KeyJ: SOFT, KeyK: DRIVE, KeyL: LOB, ShiftRight: RUN};
const read = map => { let b = 0; for (const k in map) if (held.has(k)) b |= map[k]; if ((b & 3) === 3) b &= ~3; if ((b & 12) === 12) b &= ~12; return b; };
export const input = {
  isTouch: matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches,
  one: () => read(ONE) | touch.bits, two: () => [read(P1), read(P2)], clear() { held.clear(); touch.bits = 0; },
  /** quarter turns of the view: 0 behind team 0, 1 from the side, 2 behind team 1 */
  turn(b, q) { if (!q) return b; const ring = [UP, LEFT, DOWN, RIGHT]; let o = b & ~15; ring.forEach((k, i) => { if (b & k) o |= ring[(i + q) % 4]; }); return o; }
};
addEventListener('keydown', e => { held.add(e.code); if (/^Arrow|^Space$/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', e => held.delete(e.code)); addEventListener('blur', () => input.clear());

/** Stick on the left half, three shot buttons on the right. */
export function touchPad(root) {
  const el = document.createElement('div'); el.className = 'pad'; el.innerHTML = '<div class="stick"><i><b></b></i></div><button class="shot lob" data-b="64">LỐP</button><button class="shot soft" data-b="16">BỎ NHỎ</button><button class="shot drive" data-b="32">ĐÁNH</button>'; root.append(el);
  const stick = el.querySelector('.stick'), ring = el.querySelector('i'), knob = el.querySelector('b'); let id = null, cx = 0, cy = 0, R = 1;
  const move = e => { let x = (e.clientX - cx) / R, y = (e.clientY - cy) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } knob.style.transform = `translate(${x * R * 0.9}px,${y * R * 0.9}px)`; let b = 0; if (l > 0.24) { const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)); b = [RIGHT, RIGHT | DOWN, DOWN, DOWN | LEFT, LEFT, LEFT | UP, UP, UP | RIGHT][(a + 8) % 8]; if (l > 0.92) b |= RUN; } touch.bits = touch.bits & ~(15 | RUN) | b; };
  const rest = () => { id = null; ring.style.transform = knob.style.transform = ''; touch.bits &= ~(15 | RUN); };
  stick.onpointerdown = e => { if (id !== null) return; id = e.pointerId; try { stick.setPointerCapture(id); } catch {} ring.style.transform = ''; const q = ring.getBoundingClientRect(); R = q.width / 2; cx = q.left + R; cy = q.top + R; if (Math.hypot(e.clientX - cx, e.clientY - cy) > R) { ring.style.transform = `translate(${e.clientX - cx}px,${e.clientY - cy}px)`; cx = e.clientX; cy = e.clientY; } move(e); };
  stick.onpointermove = e => { if (e.pointerId === id) move(e); }; stick.onpointerup = stick.onpointercancel = stick.onlostpointercapture = e => { if (e.pointerId === id) rest(); };
  for (const b of el.querySelectorAll('.shot')) { const bit = +b.dataset.b, up = () => { b.classList.remove('down'); touch.bits &= ~bit; }; b.onpointerdown = e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('down'); touch.bits |= bit; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = up; }
  el.oncontextmenu = e => e.preventDefault(); return el;
}
