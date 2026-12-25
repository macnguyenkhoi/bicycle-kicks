// node pickleball/test/online.mjs - two players through a stand-in room server with a slow, uneven line
import * as S from '../src/sim.js';
const {G, P, PLAYERS, PSIZE} = S; let now = 0; Object.defineProperty(globalThis, 'performance', {value: {now: () => now}}); const varint = n => { const o = []; while (n > 127) { o.push(n & 127 | 128); n >>>= 7; } o.push(n); return o; }, enc = new TextEncoder(), dec = new TextDecoder(), text = s => { const b = enc.encode(s); return [...varint(b.length), ...b]; };
globalThis.location = {protocol: 'http:'}; let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', m); };
async function session(delay, jitter, drop) {
  now = 0; let posted = 0; const mail = [], post = (t, fn) => mail.push([t, posted++, fn]), socks = [], server = {tick: 0, planned: {}, history: [], last: [0, 0], seq: [0, 0], hashes: {}, differ: 0}; const lines = [];
  const lag = () => delay + Math.random() * jitter, clock = {}; const inOrder = (key, fn) => { clock[key] = Math.max(clock[key] || 0, now + lag()); post(clock[key], fn); };
  const plan = (i, seq, args, tick) => { const t = Math.max(server.tick + 1, server.last[i], Math.min(tick, server.tick + 120)); server.last[i] = t; (server.planned[t] ||= []).push([1, 0, 0, 0, 0, ...text('p_' + i), ...varint(seq), ...args]); };
  globalThis.WebSocket = class { constructor(url) { this.readyState = 1; this.i = +url.slice(-1); socks[this.i] = this; this.first = !lines[this.i]; lines[this.i] = 1; setTimeout(() => this.onopen(), 0); }
    send(d) { inOrder('up' + this.i, () => this.take(d)); } close() { this.readyState = 3; } tell(b) { inOrder('down' + this.i, () => this.readyState === 1 && this.onmessage({data: new Uint8Array(b).buffer})); }
    take(d) { const i = this.i; let at = 2; const vi = () => { let n = 0, k = 1, b; do { b = d[at++]; n += (b & 127) * k; k *= 128; } while (b > 127); return n; };
      if (d[1] === 1) { this.tell([0, 0xe4, 0, 0, ...varint(server.seq[i]), 0, ...varint(server.history.length), ...server.history.flat()]); this.live = true; if (this.first) plan(i, 0, [1, ...text('~join'), 0], 0); }
      if (d[1] === 7) this.tell([0, 0x87, ...varint(vi()), 0]);
      if (d[1] === 13) { const seq = vi(), t = vi(); at++; if (seq > server.seq[i]) { server.seq[i] = seq; plan(i, seq, [...d.subarray(at)], t); } }
      if (d[1] === 14) { const t = vi(), h = [...d.subarray(at)].join(); const o = server.hashes[t] ||= {}; o[i] = h; if (o[0] && o[1]) { server.checked = (server.checked || 0) + 1; if (o[0] !== o[1]) server.differ++; } } } };
  const players = []; for (const i of [0, 1]) { const {Online} = await import('../src/net.js?' + delay + i + drop), heard = [], hands = {}; const o = new Online({doubles: true}, w => heard.push(w));
    globalThis.fetch = async (u, q) => ({ok: true, status: 200, json: async () => u.endsWith('challenge') ? {challenge: 'c'} : u.endsWith('hello') ? {token: 't', player_id: 'p_' + i} : {room: 'duel/ABCDEF', url: 'ws://x/' + i, ticket: 'k'}}); await o.join('ABCDEF'); await new Promise(r => setTimeout(r, 5)); now += 500; mail.sort((a, b) => a[0] - b[0] || a[1] - b[1]); while (mail.length && mail[0][0] <= now) mail.shift()[2](); players.push({o, heard, jumps: 0, bits: 0}); }
  await new Promise(r => setTimeout(r, 30)); const real = setTimeout;
  for (let f = 0; f < 60 * 60 * 4; f++) {
    now += 1000 / 60; mail.sort((a, b) => a[0] - b[0] || a[1] - b[1]); while (mail.length && mail[0][0] <= now) mail.shift()[2]();
    server.tick++; const acts = server.planned[server.tick] || [], enc1 = [...varint(acts.length), ...acts.flat()]; delete server.planned[server.tick]; server.history.push(enc1); for (const s of socks) if (s?.live && s.readyState === 1) s.tell([0, 0xe3, ...varint(server.tick), 1, ...enc1]);
    if (f % 60 === 0) for (const {o} of players) o.ping();
    players.forEach((p, i) => { const s = p.s; if (f % 11 === 0) p.bits = Math.random() < 0.35 ? S.DRIVE | (Math.random() * 16 | 0) : Math.random() * 16 | 0; const n = p.o.update(p.bits); if (n && s && p.o.sure) { const mine = PLAYERS + p.o.team * 2 * PSIZE; const d = Math.hypot(n[mine + P.x] - s[mine + P.x], n[mine + P.z] - s[mine + P.z]); if (d > 0.35 && n[G.phase] === s[G.phase] && n[G.rallies] === s[G.rallies]) p.jumps++; } p.s = n; });
    if (drop && f === 5000) { const s = socks[1]; s.readyState = 3; s.live = false; const w = globalThis.setTimeout; s.onclose(); await new Promise(r => real(r, 400)); }
    if (f % 600 === 0) await new Promise(r => real(r, 0));
  }
  const [a, b] = players; ok(a.o.sure && b.o.sure && a.o.team === 0 && b.o.team === 1, `delay ${delay}+${jitter} ms${drop ? ', one dropped line' : ''}: both play (${a.o.sure?.[G.rallies]} rallies, phase ${a.o.sure?.[G.phase]} timer ${a.o.sure?.[G.timer]}, ${a.o.sure?.[G.score0]}-${a.o.sure?.[G.score1]})`);
  ok(server.checked > 200 && !server.differ, `  ${server.checked} state checks, ${server.differ} differ`); ok(a.jumps + b.jumps < (delay > 100 ? 60 : delay > 20 ? 30 : 12), `  own player jumped ${a.jumps + b.jumps} times in 4 minutes`); if (drop) ok(b.heard.includes('lost') && b.heard.filter(x => x === 'back').length > 1, '  came back after the drop'); for (const {o} of players) o.quit();
}
await session(5, 5, false); await session(60, 40, false); await session(140, 80, true); console.log(fails ? fails + ' FAILED' : 'online ok'); process.exit(fails ? 1 : 0);
