// Everything drawn over the picture: title, notebook menus, score, messages.
import {audio} from './audio.js';
const root = document.getElementById('ui'), esc = s => String(s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'})[c]);
export const make = (cls, html = '', parent = root) => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; parent.append(e); return e; };
const ICON = {sun: '<svg viewBox="0 0 24 24" fill="#f6c62f" stroke="#1c2226" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.6"/><path d="M12 1.5v3M12 19.500v3M1.500 12h3M19.500 12h3M4.600 4.600l2 2M17.400 17.400l2 2M4.600 19.400l2-2M17.400 6.600l2-2"/></svg>', moon: '<svg viewBox="0 0 24 24" fill="#f6c62f" stroke="#1c2226" stroke-width="2" stroke-linejoin="round"><path d="M19.500 14.500A8.500 8.500 0 0 1 9.500 4.500a8.500 8.500 0 1 0 10 10z"/></svg>', on: '<svg viewBox="0 0 24 24" fill="#1c2226" stroke="#1c2226" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.500v5h4l5 4.500V5L7 9.500z"/><path fill="none" d="M15.500 9a4 4 0 0 1 0 6M18.300 6.200a8 8 0 0 1 0 11.600"/></svg>', off: '<svg viewBox="0 0 24 24" fill="#1c2226" stroke="#1c2226" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.500v5h4l5 4.500V5L7 9.500z"/><path d="M16 9.500l5 5M21 9.500l-5 5" stroke="#e4502f"/></svg>', menu: '<svg viewBox="0 0 24 24" stroke="#1c2226" stroke-width="2.800" stroke-linecap="round"><path d="M4 6.500h16M4 12h16M4 17.500h16"/></svg>'};

// --- menus: a list of rows, usable with arrows + Enter, mouse and touch ---
let card = null, rows = [], at = 0, back = null;
export const menu = {
  get open() { return !!card; },
  /** items: {label, note, go} | {label, choices: [[value, text]], value, set} | {html} */
  show(title, items, onBack = null) {
    this.close(); card = make('card', title ? `<h2>${esc(title)}</h2>` : ''); rows = []; at = 0; back = onBack;
    for (const it of items) {
      if (it.html !== undefined) { const d = document.createElement('div'); d.innerHTML = it.html; card.append(d); it.ready?.(d); continue; }
      const b = document.createElement(it.choices ? 'div' : 'button'); b.className = 'item'; const i = rows.length;
      if (it.choices) { b.innerHTML = `<span>${esc(it.label)}</span><span class="opts"></span>`; const o = b.lastChild, paint = () => { o.innerHTML = ''; for (const [v, t] of it.choices) { const q = document.createElement('button'); q.textContent = t; q.tabIndex = -1; if (v === it.value) q.className = 'sel'; q.onclick = e => { e.stopPropagation(); it.value = v; it.set(v); audio.play('select', 0.5); paint(); }; o.append(q); } }; paint(); it.step = d => { const k = it.choices.findIndex(c => c[0] === it.value), n = it.choices.length; it.value = it.choices[(k + d + n) % n][0]; it.set(it.value); audio.play('select', 0.5); paint(); }; b.onclick = () => it.step(1); }
      else { b.innerHTML = `<span>${esc(it.label)}</span>${it.note ? `<small>${esc(it.note)}</small>` : ''}`; b.onclick = () => { audio.start(); audio.play('select', 0.6); it.go(); }; }
      b.onpointerenter = () => this.focus(i, false); rows.push({b, it}); card.append(b);
    }
    this.focus(0, false); return card;
  },
  focus(i, sound = true) { if (!rows.length) return; at = (i + rows.length) % rows.length; rows.forEach((r, k) => r.b.classList.toggle('on', k === at)); if (sound) { audio.play('select', 0.3, 1.2); rows[at].b.scrollIntoView({block: 'nearest'}); } },
  close() { card?.remove(); card = null; rows = []; back = null; },
  key(e) { if (!card) return false; const c = e.code, r = rows[at]; if (c === 'ArrowDown' || c === 'ArrowUp') this.focus(at + (c === 'ArrowDown' ? 1 : -1)); else if ((c === 'ArrowLeft' || c === 'ArrowRight') && r?.it.step) r.it.step(c === 'ArrowRight' ? 1 : -1); else if ((c === 'Enter' || c === 'NumpadEnter' || c === 'Space') && r && !e.repeat) r.b.click(); else if (c === 'Escape' && back) back(); else return false; e.preventDefault(); return true; }
};

export function title(go) { const t = make('title', '<div class="logo"><b>PICKLEBALL</b><i>ĐƯỜNG PHỐ</i></div><div class="go"></div>'); t.querySelector('.go').textContent = matchMedia('(pointer: coarse)').matches ? 'CHẠM ĐỂ BẮT ĐẦU' : 'NHẤN ENTER ĐỂ BẮT ĐẦU'; t.onclick = go; return t; }

/** Room code entry with a letter pad for phones. */
export function codePad(d, done) {
  let code = ''; const L = 'ABCDEFGHJKMNPQRSTUVWXYZ'; d.innerHTML = `<div class="code">${'<b></b>'.repeat(6)}</div><div class="keys">${[...L].map(c => `<button>${c}</button>`).join('')}<button data-x>⌫</button></div>`;
  const cells = d.querySelectorAll('.code b'), paint = () => cells.forEach((c, i) => { c.textContent = code[i] || '\u00a0'; c.className = i === code.length ? 'at' : ''; }), type = c => { if (code.length < 6) { code += c; audio.play('select', 0.4, 1.2); paint(); if (code.length === 6) done(code); } }, del = () => { code = code.slice(0, -1); paint(); };
  d.querySelector('.keys').onclick = e => { if (e.target.dataset.x !== undefined) del(); else if (e.target.tagName === 'BUTTON') type(e.target.textContent); }; paint();
  return {key: e => { const c = e.key.toUpperCase(); if (e.code === 'Backspace') del(); else if (c.length === 1 && L.includes(c) && !e.ctrlKey && !e.metaKey) type(c); else return false; e.preventDefault(); return true; }, clear() { code = ''; paint(); }};
}

// --- during a match ---
export class Hud {
  constructor(actions) {
    this.score = make('score', '<div class="flip a"><b>0</b><small></small></div><div class="flip b"><b>0</b><small></small></div><div class="call"><b></b><small></small></div>'); this.bar = make('bar', `<button data-k="view"><i>V</i><span></span></button><button data-k="night" aria-label="Ngày hoặc đêm"><i>N</i><span></span></button><button data-k="sound" aria-label="Âm thanh"><i>M</i><span></span></button><button data-k="menu" aria-label="Menu"><i>ESC</i>${ICON.menu}</button>`);
    this.bar.onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k) actions[k](); }; this.meter = make('meter', '<i></i>'); this.bubble = make('bubble'); this.tags = [make('tag'), make('tag')]; this.tipBox = make('tip'); this.all = [this.score, this.bar, this.meter, this.bubble, this.tipBox, ...this.tags]; this.last = {}; this.hide();
  }
  hide() { for (const e of this.all) e.hidden = true; this.shoutBox?.remove(); }
  show() { this.score.hidden = this.bar.hidden = false; }
  set(k, v, fn) { if (this.last[k] !== v) { const old = this.last[k]; this.last[k] = v; fn(v, old); } }
  names(a, b) { const s = this.score.querySelectorAll('small'); s[0].textContent = a; s[1].textContent = b; }
  points(a, b, serving, call, who) { const f = this.score.querySelectorAll('.flip'), put = i => (v, old) => { f[i].firstChild.textContent = v; if (old !== undefined && v > 0) { f[i].classList.remove('bump'); void f[i].offsetWidth; f[i].classList.add('bump'); } }; this.set('a', a, put(0)); this.set('b', b, put(1)); this.set('s', serving, v => f.forEach((x, i) => x.classList.toggle('serve', i === v))); this.set('call', call + '|' + who, () => { this.score.querySelector('.call b').textContent = call; this.score.querySelector('.call small').textContent = who; }); }
  options(view, night, sound) { const s = this.bar.querySelectorAll('span'); this.set('view', view, v => s[0].textContent = v); this.set('night', night, v => s[1].innerHTML = ICON[v ? 'moon' : 'sun']); this.set('sound', sound, v => s[2].innerHTML = ICON[v ? 'on' : 'off']); }
  place(e, p, dx = 0, dy = 0) { if (!p || p.d < 2) { e.hidden = true; return; } e.hidden = false; const w = root.clientWidth, h = root.clientHeight, ew = e.offsetWidth, eh = e.offsetHeight; e.style.transform = `translate(${Math.max(4, Math.min(w - ew - 4, p.x * w - ew / 2 + dx))}px,${Math.max(4, Math.min(h - eh - 4, p.y * h - eh + dy))}px)`; }
  say(text, p) { if (!text) { this.bubble.hidden = true; return; } if (this.bubble.textContent !== text) this.bubble.textContent = text; this.place(this.bubble, p, 0, -8); }
  charge(k, p) { if (k === null) { this.meter.hidden = true; return; } this.place(this.meter, p, this.meter.offsetHeight * 0.55, 0); this.meter.firstChild.style.bottom = k * 100 + '%'; }
  tag(i, text, p) { const t = this.tags[i]; if (!text) { t.hidden = true; return; } if (t.textContent !== text) t.textContent = text; this.place(t, p, 0, -6); }
  tip(html) { this.set('tip', html || '', v => { this.tipBox.innerHTML = v; }); this.tipBox.hidden = !html; }
  shout(text, small = '', bad = false, ms = 1900) { this.shoutBox?.remove(); clearTimeout(this.timer); const e = this.shoutBox = make('shout' + (bad ? ' bad' : ''), `${esc(text)}${small ? `<small>${esc(small)}</small>` : ''}`); this.timer = setTimeout(() => e.remove(), ms); }
}
