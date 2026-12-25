// Online play against server/rooms.py, the football game's room server. The server only puts both
// players' key changes into numbered ticks; each browser computes the match itself. To hide the
// round trip we run ahead with our own keys and a guess for the friend's, and redo those ticks when
// the real ones arrive.
import * as S from './sim.js';
const {G, P, PLAYERS, PSIZE} = S, SCHEMA = 'pickleball-1', NS = '/v1/ns/pickleball/', enc = new TextEncoder(), dec = new TextDecoder(), wait = ms => new Promise(r => setTimeout(r, ms));
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const varint = n => { const o = []; while (n > 127) { o.push(n % 128 | 128); n = Math.floor(n / 128); } o.push(n); return o; }, text = s => { const b = enc.encode(s); return [...varint(b.length), ...b]; };
class Reader { constructor(d, at = 0) { this.d = d; this.at = at; } byte() { if (this.at >= this.d.length) throw Error('short'); return this.d[this.at++]; } varint() { let n = 0, k = 1, b; do { b = this.byte(); n += (b & 127) * k; k *= 128; } while (b > 127); return n; } blob() { const n = this.varint(); if (this.at + n > this.d.length) throw Error('short'); return this.d.subarray(this.at, this.at += n); } text() { return dec.decode(this.blob()); } }
function fnv(d) { let h = 0xcbf29ce484222325n; for (const b of d) h = (h ^ BigInt(b)) * 0x100000001b3n & 0xffffffffffffffffn; return h; }

let token, me;
async function call(path, body = {}, retry = true) {
  const r = await fetch(NS + path, {method: 'POST', headers: {'content-type': 'text/plain'}, body: JSON.stringify({method: 'POST', token, body})}), a = await r.json().catch(() => ({error: 'unavailable'}));
  if (r.status === 401 && retry && !path.startsWith('hello')) { token = null; await hello(); return call(path, body, false); } if (!r.ok) throw Object.assign(Error(a.error), {code: a.error}); return a;
}
async function hello() {
  if (token) return; const k = await crypto.subtle.generateKey({name: 'ECDSA', namedCurve: 'P-256'}, false, ['sign', 'verify']), {kty, crv, x, y} = await crypto.subtle.exportKey('jwk', k.publicKey), {challenge} = await call('hello/challenge');
  const sig = b64(await crypto.subtle.sign({name: 'ECDSA', hash: 'SHA-256'}, k.privateKey, enc.encode('rive-hello-v1\n' + challenge))), a = await call('hello', {challenge, device: {key: {kty, crv, x, y}, sig}}); token = a.token; me = a.player_id;
}

/** One online match. on(what, detail) hears: code, waiting, start, away, back, left, lost, error. */
export class Online {
  constructor(options, on) { this.options = options; this.on = on; this.meta = {players: [], cfg: null, gone: []}; this.s = null; this.sure = null; this.tick = 0; this.at = 0; this.seq = 0; this.sent = []; this.bits = 0; this.rtt = 6; this.closed = false; this.lead = 6; this.keep = {}; }
  get team() { return this.meta.players.indexOf(me); }
  async create() { await hello(); return this.open(await call('rooms/duel/connect', {create: true})); }
  async join(code) { await hello(); return this.open(await call(`rooms/duel/${code}/connect`)); }
  async quick() {
    await hello(); let ticket; this.on('waiting');
    while (!this.closed) { const a = await call('rooms/duel/match', {attributes: {group: 'quick', format: this.options.doubles ? 'doubles' : 'singles', protocol: 1}, schema: SCHEMA, ticket}); ticket = this.ticket = a.ticket; if (a.room) return this.open(await call(`rooms/${a.room}/connect`)); await wait(a.poll_ms || 1000); }
  }
  open(room) {
    if (this.closed) return; this.code = room.room.split('/').pop(); this.on('code', this.code); const w = this.ws = new WebSocket(room.url.replace(/^ws/, location.protocol === 'https:' ? 'wss' : 'ws').replace('wsss', 'wss')); w.binaryType = 'arraybuffer';
    w.onopen = () => { this.send([0, 1, 1, ...text(room.ticket), 0, 0, ...text(SCHEMA), 0]); this.ping(); this.pings = setInterval(() => this.ping(), 1000); };
    w.onmessage = e => { try { this.receive(new Uint8Array(e.data)); } catch (x) { console.error(x); } };
    w.onclose = () => { clearInterval(this.pings); if (!this.closed && this.ws === w) this.again(); };
  }
  async again(tries = 0) {                                                 // the line dropped: the seat is kept for ten seconds
    this.on('lost'); if (tries > 9) return this.fail('lost'); await wait(tries ? 1000 : 150); if (this.closed) return;
    try { this.open(await call(`rooms/duel/${this.code}/connect`)); } catch (e) { if (e.code === 'room_not_found') this.fail('gone'); else this.again(tries + 1); }
  }
  fail(why) { if (this.closed) return; this.closed = true; clearInterval(this.pings); this.ws?.close(); this.on('error', why); }
  quit() { if (this.closed) return; this.closed = true; clearInterval(this.pings); if (this.ticket && !this.ws) call('rooms/duel/match', {cancel: true, ticket: this.ticket}).catch(() => {}); try { this.ws?.close(4003); } catch {} }
  send(bytes) { if (this.ws?.readyState === 1) this.ws.send(new Uint8Array(bytes)); }
  ping() { this.send([0, 7, ...varint(Math.floor(performance.now()))]); }
  action(name, value, tick) { this.send([0, 13, ...varint(++this.seq), ...varint(tick), 0, 1, ...text(name), ...text(value)]); return this.seq; }

  receive(d) {
    const r = new Reader(d, 1), kind = r.byte();
    if (kind === 0xe3) { const first = r.varint(), n = r.varint(); for (let i = 0; i < n; i++) this.confirm(first + i, r); }
    else if (kind === 0xe4) {
      r.byte(); const base = r.varint(), seq = r.varint(), snap = r.blob(), n = r.varint(); this.seq = Math.max(this.seq, seq); this.sent = this.sent.filter(a => a.seq > seq); this.tick = base; this.meta = {players: [], cfg: null, gone: []}; this.sure = null;
      if (snap.length) { const q = new Reader(snap); this.meta = JSON.parse(q.text()); const b = snap.slice(q.at); if (b.length) this.sure = new Float64Array(b.buffer); }
      for (let i = 0; i < n; i++) this.confirm(base + 1 + i, r); this.at = 0; for (const a of this.sent) this.send([0, 13, ...varint(a.seq), ...varint(a.tick), 0, 1, ...text('p'), ...text(String(a.bits))]); this.on('back');
    } else if (kind === 0x87) { const ms = performance.now() - r.varint(); this.pings8 = [...(this.pings8 || []).slice(-7), Math.min(60, ms * 0.06)]; this.rtt = Math.max(...this.pings8); }   // plan for the slowest of the last answers
    else if (kind === 0x89) this.on('away'); else if (kind === 0x8a) this.on('back');
    else if (kind === 0xe2) { const t = r.varint(), b = this.keep[t]; if (b) this.send([0, 12, ...varint(t), ...varint(b.length), ...b]); }
    else if (kind === 0x8f) { const why = r.byte(); this.fail({1: 'ticket', 2: 'full', 3: 'version', 8: 'replaced', 14: 'ended'}[why] || 'lost'); }
  }
  /** Apply one tick from the server to the certain state. */
  confirm(tick, r) {
    const s = this.sure, m = this.meta;
    for (let k = r.varint(); k--;) {
      r.varint(); r.at += 4; const who = r.text(), seq = r.varint();
      for (let j = r.varint(); j--;) {
        const name = r.text(), value = r.text();
        if (name === '~join') { if (!m.players.includes(who)) m.players.push(who); if (who === me && m.players[0] === me && !m.cfg) this.action('cfg', JSON.stringify({d: this.options.doubles ? 1 : 0, s: crypto.getRandomValues(new Int32Array(1))[0]}), 0); }
        else if (name === '~leave') { m.gone.push(who); const t = m.players.indexOf(who); if (this.sure && this.sure[G.phase] !== S.OVER) S.forfeit(this.sure, t); if (who !== me) this.on('left', !!this.sure); }
        else if (name === 'cfg' && who === m.players[0] && !m.cfg) { try { const c = JSON.parse(value); m.cfg = {d: c.d ? 1 : 0, s: c.s | 0}; } catch {} }
        else if (name === 'p' && s) { const t = m.players.indexOf(who); if (t >= 0) S.setInput(s, t * 2, value & 255); if (who === me) this.sent = this.sent.filter(a => a.seq > seq); }
      }
    }
    if (this.sure) S.step(this.sure);
    else if (m.cfg && m.players.length === 2 && !m.gone.length) { this.sure = S.create({control: m.cfg.d ? [1, 2, 1, 2] : [1, 0, 1, 0], seed: m.cfg.s, level: 1}); this.on('start', this.team); }
    this.tick = tick; this.fresh = true;
    if (tick % 60 === 0) { const h = text(JSON.stringify(m)), b = new Uint8Array(h.length + (this.sure ? this.sure.byteLength : 0)); b.set(h); if (this.sure) b.set(new Uint8Array(this.sure.buffer), h.length); this.keep[tick] = b; delete this.keep[tick - 600]; let v = fnv(b); const o = [0, 14, ...varint(tick)]; for (let i = 0; i < 8; i++) { o.push(Number(v & 255n)); v >>= 8n; } this.send(o); }
  }
  /** Called 60 times a second with our keys; `s` is then the match to show. */
  update(bits) {
    if (!this.sure) return null; const want = this.tick + Math.ceil(this.rtt) + 3; let go = 1; if (!this.at) this.at = want; else if (this.at < want - 1) go = this.at < want - 20 ? want - this.at : 2; else if (this.at > want + 3) go = 0;
    if (bits !== this.bits) { this.bits = bits; const t = this.at + 1; this.sent.push({tick: t, bits, seq: this.action('p', String(bits), t)}); }
    this.at += go;
    if (this.fresh || !this.s) { this.s = this.sure.slice(); this.shown = this.tick; this.fresh = false; }
    const i = this.team * 2; while (this.shown < this.at) { this.shown++; for (const a of this.sent) if (a.tick <= this.shown) S.setInput(this.s, i, a.bits); S.step(this.s); } return this.s;
  }
}
