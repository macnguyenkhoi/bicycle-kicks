// Moves the eight children: legs and arms are solved towards targets, so steps, swings and
// recoveries blend without stored animation. Only for show - nothing here feeds back into the match.
import {MAT} from './street.js';
import {G, P, PLAYERS, PSIZE, RALLY, PRESERVE, POINT, OVER, SOFT, LOB, power} from './sim.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, k) => a + (b - a) * k, ease = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], lerp3 = (a, b, k) => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)];
// 3x3 matrices as three columns
const mul = (a, b) => b.map(c => [a[0][0] * c[0] + a[1][0] * c[1] + a[2][0] * c[2], a[0][1] * c[0] + a[1][1] * c[1] + a[2][1] * c[2], a[0][2] * c[0] + a[1][2] * c[1] + a[2][2] * c[2]]), apply = (m, v) => [m[0][0] * v[0] + m[1][0] * v[1] + m[2][0] * v[2], m[0][1] * v[0] + m[1][1] * v[1] + m[2][1] * v[2], m[0][2] * v[0] + m[1][2] * v[1] + m[2][2] * v[2]], turn = m => [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];
const rx = a => [[1, 0, 0], [0, Math.cos(a), Math.sin(a)], [0, -Math.sin(a), Math.cos(a)]], ry = a => [[Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)]], rz = a => [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]];

const REST = {waist: [0, 1.38, 0], neck: [0.02, 2.16, 0], hip: [0, 1.31, 0.147], knee: [0, 0.72, 0.147], ankle: [0, 0.13, 0.147], shoulder: [0.01, 1.925, 0.36], elbow: [0, 1.482, 0.317], hand: [0.03, 0.93, 0.30]};
const BUILD = [[0.70, 0.70, 0.63], [0.67, 0.67, 0.58], [0.74, 0.74, 0.69], [0.71, 0.71, 0.66], [0.66, 0.66, 0.55], [0.75, 0.75, 0.77], [0.72, 0.72, 0.60], [0.64, 0.64, 0.56]].map(b => b.map(v => v * 0.98));
/** Rotation taking the rest direction `from` (whose front is +x) to `to` with its front as close to `front` as possible. */
function aim(from, to, front) {
  const frame = (d, f) => { d = unit(d); f = unit(add(f, d, -dot(f, d))); return [d, f, cross(d, f)]; };
  return mul(frame(to, front), turn(frame(from, [1, 0, 0])));
}
/** Middle joint of a two-bone limb from a to b that bends towards `pole`. */
function bend(a, b, l1, l2, pole) {
  let d = sub(b, a), l = len(d); const u = unit(d), m = Math.min(l, (l1 + l2) * 0.995); if (l > m) { b = add(a, u, m); l = m; } l = Math.max(l, Math.abs(l1 - l2) + 0.01);
  const k = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - k * k)), side = unit(add(pole, u, -dot(pole, u))); return [add(add(a, u, k), side, h), b];
}

export class Crew {
  constructor() { this.joints = new Float32Array(8 * 15 * 16); this.kid = BUILD.map((b, i) => ({build: b, yaw: 0, phase: i, blend: 0, hand: null, paddle: null, normal: null, lean: 0, twist: 0, squat: 0.1, look: 0, nod: 0, mood: 0, blink: 100 + i * 57, speed: 0, x: 0, z: 0})); }

  /** p: {x, z, yaw, vx, vz, ready, squat, sit, lean, twist, hand, off, dir, face, lookAt, cheer, sad}, all in metres around the child */
  pose(id, p, time, dt) {
    const k = this.kid[id], s = k.build, S = v => [v[0] * s[0], v[1] * s[1], v[2] * s[2]], L = v => [v[0] * s[0], v[1] * s[1], -v[2] * s[2]], J = this.joints, base = id * 15, soft = 1 - Math.exp(-dt * 13), quick = 1 - Math.exp(-dt * 26);
    let d = p.yaw - k.yaw; d -= Math.round(d / 6.2831853) * 6.2831853; k.yaw += d * (1 - Math.exp(-dt * 10)); k.x = p.x; k.z = p.z;
    const fx = Math.cos(k.yaw), fz = Math.sin(k.yaw), W = [[fx, 0, fz], [0, 1, 0], [-fz, 0, fx]], speed = Math.hypot(p.vx || 0, p.vz || 0); k.speed += (speed - k.speed) * soft;
    const run = ease(k.speed / 1.3), dirx = speed > 0.05 ? ((p.vx * fx + p.vz * fz) / speed) : k.dx || 1, dirz = speed > 0.05 ? ((-p.vx * fz + p.vz * fx) / speed) : k.dz || 0; k.dx = mix(k.dx ?? dirx, dirx, soft); k.dz = mix(k.dz ?? dirz, dirz, soft);
    k.phase += dt * (5.4 + k.speed * 2.05); const breathe = Math.sin(time * 2.1 + id * 1.7);
    k.squat += ((p.squat ?? 0.08) - k.squat) * soft; k.lean += ((p.lean ?? 0) + k.speed * 0.045 * k.dx - k.lean) * soft; k.twist += ((p.twist ?? 0) - k.twist) * quick;
    const bob = run * Math.abs(Math.sin(k.phase)) * 0.045 + breathe * 0.004, hop = p.cheer ? Math.abs(Math.sin(time * 7.5 + id)) * 0.24 : 0, sit = p.sit ? 1 : 0, drop = sit ? S(REST.hip)[1] - 0.44 : k.squat - bob;
    const root = [p.x, hop + (p.up || 0), p.z], out = (j, origin, rot, pivot, scale = s) => {                            // world matrix: rotate and scale about the rest pivot, then place it
      const c = [0, 1, 2].map(i => apply(W, apply(rot, [i === 0 ? scale[0] : 0, i === 1 ? scale[1] : 0, i === 2 ? scale[2] : 0]))), o = add(add(root, apply(W, origin)), [0, 1, 2].map(i => -(c[0][i] * pivot[0] + c[1][i] * pivot[1] + c[2][i] * pivot[2]))), a = (base + j) * 16;
      J.set([c[0][0], c[0][1], c[0][2], 0, c[1][0], c[1][1], c[1][2], 0, c[2][0], c[2][1], c[2][2], 0, o[0], o[1], o[2], 1], a);
    };
    const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], shift = [p.shiftX || 0, 0, p.shiftZ || 0], hipsAt = add([0, S(REST.waist)[1] - drop, 0], shift), hips = mul(ry(-k.twist * 0.35), rz(-k.lean * 0.45)), chest = mul(mul(ry(-k.twist), rz(-k.lean)), rx(run * Math.sin(k.phase) * 0.05));
    out(0, [0, 0, 0], I, [0, 0, 0]); out(1, hipsAt, hips, REST.waist); out(2, hipsAt, chest, REST.waist); const on = v => add(hipsAt, apply(chest, sub(v, S(REST.waist)))), under = v => add(hipsAt, apply(hips, sub(v, S(REST.waist))));
    // head: watch the ball
    let yaw = 0, nod = 0; if (p.lookAt) { const q = sub(p.lookAt, [p.x, 1.5, p.z]), a = q[0] * fx + q[2] * fz, b = -q[0] * fz + q[2] * fx; yaw = clamp(Math.atan2(b, a), -1.15, 1.15); nod = clamp(Math.atan2(q[1], Math.hypot(a, b)), -0.55, 0.8); } if (p.sad) { nod = -0.5; yaw = 0; } k.look += (yaw - k.look) * soft; k.nod += (nod - k.nod) * soft;
    const h = 0.875; out(3, on(S(REST.neck)), mul(ry(-k.look), rz(k.nod * 0.8 - 0.03)), REST.neck, [s[0] * h, s[1] * h, s[0] * h * 0.97]);
    // legs
    const stance = p.stance ?? 0.16, stride = Math.min(0.42, 0.1 + k.speed * 0.075) * run;
    for (const side of [-1, 1]) {
      const M = side > 0 ? S : L, hip = under(M(REST.hip)), w = k.phase + (side > 0 ? 0 : Math.PI), swing = Math.cos(w), lift = Math.max(0, Math.sin(w)) * (0.05 + 0.2 * Math.min(1, k.speed / 4)) * run; let foot, pole = [1, 0, side * 0.12];
      if (p.leap) { foot = side > 0 ? [-0.52, 0.42, 0.14] : [0.30, 0.30, -0.16]; pole = [1, 0.3, side * 0.2]; }
      else if (sit) { foot = [0.40 + 0.03 * side, S(REST.ankle)[1], side * 0.15]; pole = [0.6, 1, 0]; } else foot = [swing * stride * k.dx + (p.step || 0) * side * (1 - run), S(REST.ankle)[1] + lift, side * (0.10 + stance * (1 - run * 0.7)) + swing * stride * k.dz * 0.9]; foot = add(foot, shift, 0.35);
      const l1 = len(sub(M(REST.knee), M(REST.hip))), l2 = len(sub(M(REST.ankle), M(REST.knee))), [knee, ankle] = bend(hip, foot, l1, l2, pole), j = side > 0 ? 7 : 4, a = sub(knee, hip), b = sub(ankle, knee), front = u => { const q = add(pole, unit(u), -dot(pole, unit(u))); return len(q) < 0.05 ? [1, 0, 0] : q; };
      out(j, hip, aim(sub(REST.knee, REST.hip), a, front(a)), M2(REST.hip, side)); out(j + 1, knee, aim(sub(REST.ankle, REST.knee), b, front(b)), M2(REST.knee, side)); out(j + 2, ankle, mul(ry(-side * 0.16 * (1 - run)), rz(-lift * 2.4 * k.dx)), M2(REST.ankle, side));
    }
    // arms: right hand holds the paddle
    const swingArm = Math.cos(k.phase), idle = [0.30 + 0.01 * breathe, 1.02, 0.12], target = p.hand || idle, off = p.off || [0.25, 1.0, -0.16 - 0.04 * breathe]; k.hand = k.hand ? lerp3(k.hand, target, p.snap ? 1 : quick) : target;
    const right = add(k.hand, [run * swingArm * 0.05, 0, 0], p.hand ? 0 : 1); k.left = k.left ? lerp3(k.left, add(off, [run * -swingArm * 0.13, run * 0.03, 0]), soft) : off;
    for (const side of [-1, 1]) {
      const M = side > 0 ? S : L, shoulder = on(M(REST.shoulder)), goal = side > 0 ? right : k.left, l1 = len(sub(M(REST.elbow), M(REST.shoulder))), l2 = len(sub(M(REST.hand), M(REST.elbow))), pole = apply(chest, [-0.55, -0.75, side * 0.5]), [elbow, hand] = bend(shoulder, goal, l1, l2, pole), j = side > 0 ? 12 : 10, a = sub(elbow, shoulder), b = sub(hand, elbow), front = u => add([0, 0, 0], pole, -1);
      out(j, shoulder, aim(M(sub(REST.elbow, REST.shoulder)), a, front(a)), M2(REST.shoulder, side)); out(j + 1, elbow, aim(M(sub(REST.hand, REST.elbow)), b, front(b)), M2(REST.elbow, side)); if (side > 0) k.grip = add(root, apply(W, hand));
    }
    const pd = unit(p.dir || [0.55, 0.75, -0.25]), pn = unit(p.face || [1, 0, 0]); k.dir = k.dir ? unit(lerp3(k.dir, pd, p.snap ? 1 : quick)) : pd; k.norm = k.norm ? unit(lerp3(k.norm, pn, p.snap ? 1 : quick)) : pn; k.paddle = apply(W, k.dir); k.normal = apply(W, k.norm);
    k.mood += ((p.cheer ? 1 : p.effort || 0) - k.mood) * soft; J.set([0, 0, 0, 0, 0, 0, 0.35, 0.94, 0, 0, 0, time + id * 3.1, 0, 0, clamp(k.speed / 5, 0, 1), 0], (base + 14) * 16);
    k.head = add(root, apply(W, on(S(REST.neck)))); return k;
  }
}
const M2 = (v, side) => side > 0 ? v : [v[0], v[1], -v[2]];

/** Paddle: a rounded face, edge guard and grip. dir points from the grip to the tip, n out of the face. */
export function paddle(m, at, dir, n, colour) {
  n = unit(add(n, dir, -dot(n, dir))); const s = cross(n, dir), put = (a, b, c) => [at[0] + dir[0] * a + s[0] * b + n[0] * c, at[1] + dir[1] * a + s[1] * b + n[1] * c, at[2] + dir[2] * a + s[2] * b + n[2] * c];
  const N = 18, rim = []; for (let i = 0; i < N; i++) { const a = i / N * 6.2831853, c = Math.cos(a), q = Math.sin(a), e = 0.55; rim.push([0.275 + 0.150 * Math.sign(c) * Math.abs(c) ** e, 0.112 * Math.sign(q) * Math.abs(q) ** e]); }
  for (const e of [1, -1]) { const nn = n.map(v => v * e), c = m.vertex(...put(0.275, 0, 0.011 * e), ...nn, colour, MAT.PLAIN), f = m.n; for (const [a, b] of rim) m.vertex(...put(a, b, 0.010 * e), ...nn, colour, MAT.PLAIN); for (let i = 0; i < N; i++) e > 0 ? m.tri(c, f + i, f + (i + 1) % N) : m.tri(c, f + (i + 1) % N, f + i);
    const stripe = [255, 240, 205], q = [[0.17, -0.10], [0.21, -0.105], [0.38, 0.098], [0.34, 0.105]].map(([a, b]) => put(a, b, 0.0125 * e)); e > 0 ? m.quad(...q, stripe, MAT.PLAIN, undefined, 0, nn) : m.quad(q[3], q[2], q[1], q[0], stripe, MAT.PLAIN, undefined, 0, nn); }
  const f = m.n; for (const [a, b] of rim) { const o = unit([a - 0.275, b, 0]), nn = [0, 1, 2].map(i => dir[i] * o[0] + s[i] * o[1]); m.vertex(...put(a, b, 0.011), ...nn, [38, 34, 42], MAT.PLAIN); m.vertex(...put(a, b, -0.011), ...nn, [38, 34, 42], MAT.PLAIN); }
  for (let i = 0; i < N; i++) { const a = f + i * 2, b = f + (i + 1) % N * 2; m.tri(a, a + 1, b + 1); m.tri(a, b + 1, b); }
  m.tube([put(-0.055, 0, 0), put(0.06, 0, 0), put(0.135, 0, 0)], [0.019, 0.017, 0.013], [46, 38, 44], MAT.PLAIN, 7);
}
/** Conical leaf hat, tied under the chin. */
export function leafHat(m, joint, o) {
  const at = (x, y, z) => [0, 1, 2].map(i => joint[o + i] * x + joint[o + 4 + i] * y + joint[o + 8 + i] * z + joint[o + 12 + i]), C = [0.03, 2.60, 0], R = 0.52, N = 20, rings = [[1, -0.17], [0.97, -0.13], [0.72, 0.02], [0.46, 0.18], [0.22, 0.32], [0.02, 0.42]], up = unit([joint[o + 4], joint[o + 5], joint[o + 6]]); let last = -1;
  rings.forEach(([r, y], i) => { const first = m.n, c = i & 1 ? [231, 206, 148] : [243, 224, 172]; for (let j = 0; j <= N; j++) { const a = j / N * 6.2831853, q = at(C[0] + Math.cos(a) * R * r, C[1] + y, C[2] + Math.sin(a) * R * r), p = at(C[0], C[1] + y, C[2]); m.vertex(...q, ...unit(add(unit(sub(q, p)), up, 0.9)), c, MAT.PLAIN); } if (last >= 0) for (let j = 0; j < N; j++) { m.tri(last + j, first + j, first + j + 1); m.tri(last + j, first + j + 1, last + j + 1); } last = first; });
  const c = m.vertex(...at(C[0], C[1] + 0.2, C[2]), ...up.map(v => -v), [120, 92, 60], MAT.PLAIN), f = m.n; for (let j = 0; j <= N; j++) { const a = j / N * 6.2831853; m.vertex(...at(C[0] + Math.cos(a) * R, C[1] - 0.17, C[2] + Math.sin(a) * R), ...up.map(v => -v), [150, 118, 78], MAT.PLAIN); } for (let j = 0; j < N; j++) m.tri(c, f + j, f + j + 1);
}

/** Turn the state of a player into a pose. ball is the drawn ball position. */
export function playerPose(s, i, ball, x, z) {
  const p = PLAYERS + i * PSIZE, team = i >> 1, g = team ? -1 : 1, base = team ? Math.PI / 2 : -Math.PI / 2, vx = s[p + P.vx], vz = s[p + P.vz], swing = s[p + P.swing], phase = s[G.phase], serving = phase === PRESERVE && i === s[G.server];
  // body frame: forward is towards the net, right is the player's own right
  const local = q => [-(q[2] - z) * g, q[1], (q[0] - x) * g], b = local(ball), out = {x, z, yaw: base, vx, vz, lookAt: ball, squat: 0.13, stance: 0.17, lean: 0.24, hand: [0.40, 1.06, 0.07], off: [0.36, 1.04, -0.10], dir: [0.42, 0.86, -0.28], face: [0.9, -0.3, 0.05]};
  if (phase === POINT || phase === OVER) { out.squat = 0.05; out.lean = 0.05; out.hand = [0.2, 0.74, 0.33]; out.off = [0.12, 0.78, -0.33]; out.dir = [0.75, -0.6, 0.1]; if (s[G.won] === team && (phase === OVER || s[G.timer] < 85)) { out.cheer = 1; out.hand = [0.12, 1.86, 0.38]; out.off = [0.12, 1.8, -0.4]; out.dir = [0, 1, 0.12]; out.yaw = base + (phase === OVER ? 1.2 * g * Math.sin(i * 2 + 1) : 0); } else if (s[G.won] !== team) out.sad = 1; }
  if (serving) {
    const c = s[p + P.charge], k = c ? power(c) : 0; out.lean = 0.16; out.squat = 0.08 + 0.05 * k; out.step = -0.14; out.off = [0.36, 0.84, 0.16]; out.hand = [mix(0.12, -0.34, k), mix(0.80, 0.78, k), 0.40]; out.dir = [mix(0.35, -0.82, k), -0.72, 0.1]; out.face = [0.9, 0.25, 0]; out.twist = 0.55 * k + 0.1; out.lookAt = [x, 0.6, z - g * 3];
  } else if (phase === RALLY && (s[p + P.shot] || (s[p + P.plan] > 1 && s[p + P.tt] - s[G.tick] < 40)) && swing > 12) {          // winding up: paddle back, then through to the ball
    const kind = s[p + P.shot] || s[p + P.plan], side = b[2] >= -0.12 ? 1 : -1, d = Math.hypot(b[0], b[2]), near = 1 - ease((d - 1.0) / 1.7), high = b[1] > 1.45 && near > 0.1, big = kind === SOFT ? 0.45 : 1;
    const back = high ? [-0.12, 1.62, 0.34] : side > 0 ? [mix(0.2, -0.32, big), 0.96, 0.62] : [mix(0.24, -0.06, big), 0.98, -0.36], hit = contactHand(b, side, high); out.hand = lerp3(back, hit, near * 0.55); out.dir = lerp3(high ? [-0.5, 0.75, 0.1] : side > 0 ? [-0.35, 0.15, 0.9] : [-0.3, 0.2, -0.9], hitDir(side, high), near * 0.55); out.face = [1, kind === SOFT ? 0.45 : 0.1, 0];
    out.off = side > 0 ? [0.42, 1.12, -0.12] : [0.12, 1.0, -0.3]; out.twist = side * mix(0.75, 0.2, near) * big; out.squat = b[1] < 0.7 ? 0.24 : 0.15; out.step = -0.12 * side;
  }
  if (swing < 26 && phase !== PRESERVE) {
    const c = local([s[p + P.cx], s[p + P.cy], s[p + P.cz]]), side = s[p + P.hand], kind = s[p + P.kind], high = c[1] > 1.45, serve = kind === 0, k = ease(swing / 13), e = ease((swing - 15) / 11), hit = contactHand(c, side, high || serve), soft = kind === SOFT ? 0.4 : 1;
    const thru = high ? [0.52, 0.85, -0.12] : side > 0 ? [mix(hit[0] + 0.16, 0.42, soft), kind === LOB ? 1.62 : mix(hit[1] + 0.12, 1.42, soft), mix(hit[2], -0.26, soft)] : [mix(hit[0] + 0.12, 0.34, soft), kind === LOB ? 1.55 : mix(hit[1] + 0.12, 1.36, soft), mix(hit[2], 0.5, soft)];
    out.hand = lerp3(lerp3(hit, thru, k), out.hand, e); out.dir = lerp3(lerp3(serve ? [0.55, -0.75, 0.25] : hitDir(side, high), high ? [0.7, -0.65, -0.2] : side > 0 ? [0.25, 0.75, -0.6 * soft] : [0.3, 0.7, 0.6 * soft], k), out.dir, e); out.face = lerp3([1, kind === SOFT ? 0.5 : 0.12, 0], [0.7, 0.2, -side * 0.6], k); out.twist = mix(side * 0.15, -side * 0.7 * soft, k) * (1 - e); out.snap = swing < 2; out.squat = 0.16; out.effort = 1; out.step = -0.13 * side;
  }
  return out;
}
const hitDir = (side, high) => high ? [0.35, 0.93, 0.1] : [0.28, 0.12, side];
// the hand is one paddle length away from the ball
const contactHand = (b, side, high) => { const d = unit(hitDir(side, high)), h = [b[0] - d[0] * 0.27, b[1] - d[1] * 0.27, b[2] - d[2] * 0.27]; return [clamp(h[0], -0.25, 0.7), clamp(h[1], 0.35, 1.95), clamp(h[2], -0.75, 0.85)]; };
