// node pickleball/test/rules.mjs - plays matches (computer players, a decent and a wild key presser) and checks every rally against the rules
import * as S from '../src/sim.js';
const {G, P, PLAYERS, PSIZE, EV, WHY, COURT} = S, name = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [v, k])), why = name(WHY);
let fails = 0; const all_why = new Set(); const ok = (c, m) => { if (!c && fails++ < 12) console.log('FAIL', m); };
const same = (a, b) => { for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return false; return true; };

const keys = {                                                             // what a human might press, from the state alone
  wild: (s, i, r) => { const m = r.bits | 0; if (s[G.tick] % 9 === 0) r.bits = Math.random() * 256 & (Math.random() < 0.5 ? 255 : 143); return m; },
  decent: (s, i) => { const p = PLAYERS + i * PSIZE, team = S.teamOf(i), g = S.signOf(team), t = s[G.tick]; let b = 0;
    if (s[G.phase] === S.PRESERVE) return s[G.server] === i && s[G.timer] > 60 && (s[p + P.charge] < 10 || S.power(s[p + P.charge]) < 0.62) ? S.DRIVE : 0; if (s[G.phase] !== S.RALLY) return 0;
    const foe = S.teamOf(s[G.hitter]) !== team; let tx = s[p + P.x], tz = s[G.hits] > 2 ? 2.6 : 7; if (foe) { const x = s[G.bounces] ? s[G.bx] : s[G.landX]; if (s[G.doubles] && x * g < -0.4 === !(s[p + P.x] * g < 0)) return 0; tx = x - 0.5 * g; tz = s[G.bounces] ? s[G.bz] * g + 0.35 : Math.abs(s[G.landZ]) + 1.2; }
    const x = tx - s[p + P.x], z = tz - s[p + P.z] * g; if (Math.abs(x) > 0.15) b |= x > 0 ? S.RIGHT : S.LEFT; if (Math.abs(z) > 0.15) b |= z * g > 0 ? S.DOWN : S.UP; if (foe && t % 16 < 8) b |= s[p + P.z] * g < 3.6 ? S.SOFT : S.DRIVE; return b; }
};
function match(control, level, seed, how) {
  const s = S.create({control, level, seed}), twin = S.create({control, level, seed}), dbl = !!control[1], hand = [{}, {}, {}, {}];
  const r = {rallies: 0, why: {}, len: [], ticks: 0, aces: 0, soft: 0, hits: 0}; let seen = 0, serving = null, bounce = 0, hits = 0, last = -1, mustLose = null, dead = 0;
  let want = {score: [0, 0], team: s[G.team], number: 2, server: s[G.server], court: [0, 1, 0, 1]};
  while (s[G.phase] !== S.OVER && s[G.tick] < 60 * 60 * 40) {
    if (how) for (let i = 0; i < 4; i++) if (control[i] === S.HUMAN) { const b = keys[how](s, i, hand[i]); S.setInput(s, i, b); S.setInput(twin, i, b); }
    S.step(s); S.step(twin);
    seen = S.eventsSince(s, seen, (t, a, b, tick) => {
      if (t === EV.READY) {
        ok(a === want.server && s[G.team] === want.team && (!dbl || s[G.number] === want.number), `server ${a} want ${want.server} number ${s[G.number]} want ${want.number}`);
        ok(s[G.score0] === want.score[0] && s[G.score1] === want.score[1], 'score');
        if (dbl) for (let i = 0; i < 4; i++) ok(s[PLAYERS + i * PSIZE + P.court] === want.court[i], 'court ' + i);
        else ok(s[PLAYERS + a * PSIZE + P.court] === (want.score[want.team] & 1), 'singles court');
        hits = bounce = 0; mustLose = null; dead = 0;
      }
      if (t === EV.SERVE) { hits = 1; last = a; bounce = 0; const z = Math.abs(s[PLAYERS + a * PSIZE + P.z]), x = s[PLAYERS + a * PSIZE + P.x], g = S.signOf(S.teamOf(a)), c = s[PLAYERS + a * PSIZE + P.court];
        ok(z > COURT.halfLength, 'foot fault'); ok(x * (c ? -g : g) >= 0 && Math.abs(x) <= COURT.halfWidth, 'serving area'); }
      if (t === EV.HIT && !dead) { r.hits++; const kind = b & ~3; if (kind === S.SOFT) r.soft++; const z = s[PLAYERS + a * PSIZE + P.z];
        ok(S.teamOf(a) !== S.teamOf(last), 'hit twice by a side');
        if (!bounce && hits <= 2) mustLose = S.teamOf(a); if (!bounce && Math.abs(z) <= COURT.kitchen + 0.02) mustLose = S.teamOf(a);
        hits++; last = a; bounce = 0; }
      if (t === EV.BOUNCE && !dead) { const team = S.teamOf(last), g = S.signOf(team);
        if (!bounce) { const own = b * g > 0, out = Math.abs(a) > COURT.halfWidth || Math.abs(b) > COURT.halfLength;
          const c = s[PLAYERS + last * PSIZE + P.court], box = hits === 1 && (a * (want.court[last] && dbl || !dbl && c ? -g : g) > 0 || Math.abs(b) <= COURT.kitchen);
          if (own || out || box) mustLose = team; } else mustLose = 1 - team; bounce++; }
      if ([EV.POINT, EV.SIDEOUT, EV.SECOND].includes(t)) {
        dead = 1; const winner = s[G.won]; r.rallies++; all_why.add(why[s[G.why]]); r.why[why[s[G.why]]] = (r.why[why[s[G.why]]] || 0) + 1; r.len.push(s[G.rally]);
        if (![WHY.BODY, WHY.MOMENTUM, WHY.WRONG, WHY.TIME].includes(s[G.why])) ok(mustLose !== null && winner === 1 - mustLose, `winner ${winner} lose ${mustLose} ${why[s[G.why]]}`);
        const T = want.team;                                              // the scoring rules once more, written independently
        if (winner === T) { ok(t === EV.POINT, 'point'); want.score[T]++; if (dbl) { want.court[2 * T] ^= 1; want.court[2 * T + 1] ^= 1; } }
        else if (dbl && want.number === 1) { ok(t === EV.SECOND, 'second'); want.number = 2; want.server ^= 1; }
        else { ok(t === EV.SIDEOUT, 'side out'); want.team = 1 - T; want.number = 1; want.server = dbl ? [2 * want.team, 2 * want.team + 1].find(i => want.court[i] === 0) : 2 * want.team; }
      }
    });
  }
  ok(same(s, twin), 'not deterministic'); ok(!s.some(Number.isNaN), 'NaN');
  const a = s[G.score0], b = s[G.score1]; ok(Math.max(a, b) >= 11 && Math.abs(a - b) >= 2, `final ${a}-${b}`);
  r.score = `${a}-${b}`; r.won = a > b; r.ticks = s[G.tick]; return r;
}
for (const [label, control, how] of [['doubles', [2, 2, 2, 2]], ['singles', [2, 0, 2, 0]], ['decent player, singles', [1, 0, 2, 0], 'decent'], ['decent player, doubles', [1, 2, 2, 2], 'decent'], ['wild keys, singles', [1, 0, 1, 0], 'wild'], ['wild keys, doubles', [1, 1, 1, 1], 'wild']]) for (const level of how === 'wild' ? [1] : [0, 1, 2]) {
  const t = Date.now(), all = Array.from({length: 12}, (_, k) => match(control, level, 77 + k * 13, how)), sum = f => all.reduce((x, r) => x + f(r), 0), n = sum(r => r.rallies), w = {};
  for (const r of all) for (const k in r.why) w[k] = (w[k] || 0) + r.why[k];
  const len = all.flatMap(r => r.len).sort((a, b) => a - b);
  console.log(label, level, 'minutes', (sum(r => r.ticks) / 12 / 3600).toFixed(1), 'rallies', (n / 12).toFixed(0), 'shots/rally mean', (sum(r => r.hits) / n + 1).toFixed(1), 'median', len[len.length >> 1], 'max', len.at(-1), 'soft', (sum(r => r.soft) / sum(r => r.hits)).toFixed(2), JSON.stringify(Object.fromEntries(Object.entries(w).map(([k, v]) => [k, +(v / n).toFixed(2)]))), all.slice(0, 5).map(r => r.score).join(' '), `won ${sum(r => r.won ? 1 : 0)}/12`, (Date.now() - t) + 'ms');
}
// serves: too soft, good, too hard, and none at all
for (const [hold, want] of [[4, WHY.SERVE_BOX], [36, 0], [50, WHY.OUT], [0, WHY.TIME]]) { let hit = 0; for (let seed = 1; seed < 21; seed++) { const s = S.create({control: [1, 0, 1, 0], seed}), i = s[G.server], from = s[G.team]; for (let t = 0; t < 700 && s[G.phase] !== S.POINT && !s[G.bounces]; t++) { S.setInput(s, i, hold && t > 60 && t <= 60 + hold ? S.DRIVE : 0); S.step(s); } if (s[G.why]) all_why.add(why[s[G.why]]); if (s[G.why] === want && (want ? s[G.won] !== from && s[G.score0] + s[G.score1] === 0 : s[G.bounces] === 1)) hit++; } ok(hit >= 19, `serve held ${hold}: ${hit}/20 as expected`); console.log('serve held', hold, 'ticks ->', why[want] || 'good', hit + '/20'); }
{ const s = S.create({control: [1, 0, 1, 0]}); s[G.phase] = S.RALLY; s[G.hits] = 3; s[G.hitter] = 2; s[G.bx] = s[PLAYERS + P.x]; s[G.bz] = s[PLAYERS + P.z] - 1; s[G.by] = 1; s[G.vz] = 9; for (let i = 0; i < 20; i++) S.step(s); if (s[G.why] === WHY.BODY && s[G.won] === 1) all_why.add('BODY'); }
const missing = Object.keys(WHY).filter(k => k !== 'LEFT' && !all_why.has(k)); ok(!missing.length, 'never happened: ' + missing);
console.log(fails ? fails + ' FAILED' : 'all rules hold'); process.exit(fails ? 1 : 0);
