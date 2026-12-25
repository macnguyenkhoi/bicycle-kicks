// Pickleball match: ball flight, rules, players and computer opponents.
//
// The whole match is one Float64Array and step() only uses + - * / and exact Math functions, so two
// browsers that get the same inputs compute the same match, bit for bit. Online play relies on that.
//
// Units are metres and ticks of 1/60 s. The net is the line z = 0. Team 0 plays at z > 0, team 1 at
// z < 0. Players 0 and 1 are team 0, players 2 and 3 are team 1; singles uses 0 and 2.

export const HZ = 60, DT = 1 / HZ;
export const COURT = {
  halfWidth: 3.048, halfLength: 6.706, kitchen: 2.134,          // 20 x 44 ft, 7 ft non-volley zone
  netPost: 0.914, netMiddle: 0.864, netHalf: 3.353, ball: 0.037   // 36 in at the posts, 34 in in the middle
};
export const LEFT = 1, RIGHT = 2, UP = 4, DOWN = 8, SOFT = 16, DRIVE = 32, LOB = 64, RUN = 128;  // input bits
const SHOTS = SOFT | DRIVE | LOB;
export const PRESERVE = 0, RALLY = 1, POINT = 2, OVER = 3;        // phases
export const NONE = 0, HUMAN = 1, CPU = 2;                        // who controls a player
// why a rally ended
export const WHY = {NET: 1, OUT: 2, SERVE_BOX: 3, KITCHEN: 4, TWO_BOUNCE: 5, DOUBLE: 6, BODY: 7, WRONG: 8, TIME: 9, MOMENTUM: 10, LEFT: 11};
export const EV = {SERVE: 1, HIT: 2, BOUNCE: 3, NET: 4, CORD: 5, POINT: 6, SIDEOUT: 7, SECOND: 8, OVER: 9, READY: 10, WHIFF: 11, START: 12};

// --- layout of the state ---------------------------------------------------------------------------
let n = 0;
const at = names => Object.fromEntries(names.split(' ').map(k => [k, n++]));
export const G = at(`tick phase timer doubles level practice target score0 score1 team number server seed
  bx by bz vx vy vz spin hits bounces hitter serve landX landZ landT why won rallies first events ready0 ready1 longest rally fromKitchen`.replace(/\s+/g, ' '));
export const PLAYERS = n, PSIZE = 32, RING = PLAYERS + 4 * PSIZE, RINGS = 12, SIZE = RING + RINGS * 4;
export const P = Object.fromEntries(`on x z vx vz court input last shot since swing kind hand cx cy cz quality volley charge
  aim aimZ aimT think tx tz tt plan planX planZ pressed face prep`.replace(/\s+/g, ' ').split(' ').map((k, i) => [k, i]));

export const teamOf = i => i >> 1;
export const signOf = team => team ? -1 : 1;                       // side of the net
const pl = (i, f) => PLAYERS + i * PSIZE + f;
const abs = Math.abs, min = Math.min, max = Math.max, sqrt = Math.sqrt;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

function random(s) {                                               // 0..1, mulberry32
  let t = s[G.seed] = (s[G.seed] + 0x6D2B79F5) | 0;
  t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
const spread = s => random(s) + random(s) - 1;                      // -1..1, most often near 0

export function event(s, type, a = 0, b = 0) {
  const i = RING + s[G.events]++ % RINGS * 4; s[i] = type; s[i + 1] = a; s[i + 2] = b; s[i + 3] = s[G.tick];
}
/** Call fn(type, a, b, tick, number) for each event after number `seen`; returns the new count. */
export function eventsSince(s, seen, fn) {
  for (let k = max(seen, s[G.events] - RINGS); k < s[G.events]; k++) { const i = RING + k % RINGS * 4; fn(s[i], s[i + 1], s[i + 2], s[i + 3], k); }
  return s[G.events];
}

// --- match -------------------------------------------------------------------------------------------

/** control: NONE, HUMAN or CPU for each of the four players. level: 0 easy, 1 medium, 2 hard. */
export function create({control, seed = 1, level = 1, practice = 0, target = 11}) {
  const s = new Float64Array(SIZE);
  s[G.seed] = seed | 0; s[G.level] = level; s[G.practice] = practice; s[G.target] = target;
  s[G.doubles] = control[1] || control[3] ? 1 : 0;
  for (let i = 0; i < 4; i++) s[pl(i, P.on)] = control[i];
  start(s); return s;
}

export function start(s) {
  s[G.score0] = s[G.score1] = s[G.rallies] = s[G.longest] = s[G.ready0] = s[G.ready1] = 0;
  s[G.team] = s[G.practice] ? (s[G.practice] === 1 ? 0 : 1) : random(s) < 0.5 ? 0 : 1;
  s[G.number] = 2;                                                 // 0-0-2: the first side gets one server only
  for (let i = 0; i < 4; i++) s[pl(i, P.court)] = i & 1;
  s[G.server] = s[G.team] * 2; event(s, EV.START); setup(s);
}

const doubles = s => s[G.doubles] === 1;
export const scoreOf = (s, team) => s[G.score0 + team];

/** Put everybody in place for the next serve. */
function setup(s) {
  const team = s[G.team], server = s[G.server];
  if (!doubles(s)) for (const i of [0, 2]) s[pl(i, P.court)] = scoreOf(s, team) & 1;    // singles: the server's score decides
  const court = s[pl(server, P.court)];
  for (let i = 0; i < 4; i++) {
    if (!s[pl(i, P.on)]) continue;
    const g = signOf(teamOf(i)), side = s[pl(i, P.court)] ? -g : g, mine = teamOf(i) === team;   // right-hand court first
    let x = side * 1.55, z = 7.15;
    if (i === server) x = side * 0.75;
    else if (mine) z = 6.95;                                        // the serving side stays back: two-bounce rule
    else if (s[pl(i, P.court)] === court) { x = side * 1.75; z = 7.25; }
    else z = COURT.kitchen + 0.32;
    for (let f = P.vx; f < PSIZE; f++) if (f !== P.court && f !== P.input && f !== P.last) s[pl(i, f)] = 0;
    s[pl(i, P.x)] = x; s[pl(i, P.z)] = g * z; s[pl(i, P.tx)] = x; s[pl(i, P.tz)] = g * z; s[pl(i, P.face)] = 0;
    s[pl(i, P.swing)] = 99;
  }
  s[G.phase] = PRESERVE; s[G.timer] = 0; s[G.hits] = s[G.bounces] = s[G.why] = s[G.rally] = 0; s[G.hitter] = -1; s[G.landT] = 0;
  holdBall(s); event(s, EV.READY, server, s[G.number]);
}

function holdBall(s) {
  const i = s[G.server], g = signOf(teamOf(i));
  s[G.bx] = s[pl(i, P.x)] + g * 0.34; s[G.by] = 0.78; s[G.bz] = s[pl(i, P.z)] - g * 0.34; s[G.vx] = s[G.vy] = s[G.vz] = s[G.spin] = 0;
}

/** The rally is over and `team` won it. */
function finish(s, team, why) {
  if (s[G.phase] !== RALLY && s[G.phase] !== PRESERVE) return;
  s[G.phase] = POINT; s[G.timer] = 0; s[G.why] = why; s[G.won] = team; s[G.rallies]++;
  if (s[G.rally] > s[G.longest]) s[G.longest] = s[G.rally];
  for (let i = 0; i < 4; i++) s[pl(i, P.shot)] = 0;
  if (s[G.practice]) { event(s, EV.POINT, team, why); return; }
  if (team === s[G.team]) {                                        // only the serving side scores
    s[G.score0 + team]++; event(s, EV.POINT, team, why);
    if (doubles(s)) for (let i = team * 2; i < team * 2 + 2; i++) s[pl(i, P.court)] = 1 - s[pl(i, P.court)];
    const a = scoreOf(s, team), b = scoreOf(s, 1 - team);
    if (a >= s[G.target] && a - b >= 2) { s[G.phase] = OVER; event(s, EV.OVER, team); }
  } else if (doubles(s) && s[G.number] === 1) {
    s[G.number] = 2; s[G.server] ^= 1; event(s, EV.SECOND, team, why);
  } else {
    s[G.team] = 1 - s[G.team]; s[G.number] = 1;
    let next = s[G.team] * 2;
    if (doubles(s) && s[pl(next, P.court)] === 1) next++;            // a new side starts with whoever stands on the right
    s[G.server] = next; event(s, EV.SIDEOUT, s[G.team], why);
  }
}

/** A player gave up or the connection was lost for good. */
export function forfeit(s, team) { s[G.phase] = OVER; s[G.won] = 1 - team; s[G.why] = WHY.LEFT; s[G.timer] = 0; event(s, EV.OVER, 1 - team); }

// --- ball ----------------------------------------------------------------------------------------------

const GRAVITY = 9.81, DRAG = 0.034, CURL = 0.0062, SUB = 2, H = DT / SUB;
const b = {x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, spin: 0};           // working copy
const load = s => { b.x = s[G.bx]; b.y = s[G.by]; b.z = s[G.bz]; b.vx = s[G.vx]; b.vy = s[G.vy]; b.vz = s[G.vz]; b.spin = s[G.spin]; };
const store = s => { s[G.bx] = b.x; s[G.by] = b.y; s[G.bz] = b.z; s[G.vx] = b.vx; s[G.vy] = b.vy; s[G.vz] = b.vz; s[G.spin] = b.spin; };
export const netHeight = x => { const k = min(1, abs(x) / COURT.halfWidth); return COURT.netMiddle + (COURT.netPost - COURT.netMiddle) * k * k; };

function fly() {                                                    // half a tick
  const v = sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz), k = 1 - DRAG * v * H;
  b.vx *= k; b.vz *= k; b.vy = b.vy * k - (GRAVITY + CURL * b.spin * v * v * 0.5) * H;
  b.x += b.vx * H; b.y += b.vy * H; b.z += b.vz * H;
}
function bounce() {
  const speed = sqrt(b.vx * b.vx + b.vz * b.vz);
  b.y = COURT.ball; b.vy = -b.vy * 0.66;
  const keep = speed > 0 ? clamp(0.74 + 0.1 * b.spin, 0.5, 0.92) : 0;   // topspin kicks on, backspin holds up
  b.vx *= keep; b.vz *= keep; b.spin *= 0.4;
}

/** Where a ball hit from here lands: {x, z, t, net: height above the net or 99}. */
const land = {x: 0, z: 0, t: 0, net: 99};
function trace(x, y, z, vx, vy, vz, spin) {
  b.x = x; b.y = y; b.z = z; b.vx = vx; b.vy = vy; b.vz = vz; b.spin = spin; land.net = 99;
  for (let i = 0; i < 600; i++) {
    const from = b.z, fy = b.y, fx = b.x; fly();
    if (from * b.z <= 0 && from !== b.z) { const k = from / (from - b.z); land.net = fy + (b.y - fy) * k - netHeight(fx + (b.x - fx) * k); }
    if (b.y <= COURT.ball && b.vy < 0) { land.x = b.x; land.z = b.z; land.t = i / SUB; return land; }
  }
  land.x = b.x; land.z = b.z; land.t = 300; return land;
}

const aimed = {vx: 0, vy: 0, vz: 0, spin: 0};
/** Velocity that carries the ball from (x,y,z) to (tx,tz) in about `time` seconds, clearing the net by `clear`. */
function solve(x, y, z, tx, tz, time, clear, spin) {
  for (let tries = 0; tries < 14; tries++) {
    let vx = (tx - x) / time, vz = (tz - z) / time, vy = GRAVITY * time / 2 - (y - COURT.ball) / time;
    for (let i = 0; i < 7; i++) {
      trace(x, y, z, vx, vy, vz, spin);
      const ex = tx - land.x, ez = tz - land.z, et = time - land.t * DT;
      vx += ex / time * 0.9; vz += ez / time * 0.9; vy += et * GRAVITY * 0.42;
    }
    trace(x, y, z, vx, vy, vz, spin); aimed.vx = vx; aimed.vy = vy; aimed.vz = vz; aimed.spin = spin;
    if (land.net >= clear) return;
    time *= 1.09;
  }
}

// --- hitting --------------------------------------------------------------------------------------------

export const REACH = 1.2;
const inKitchen = z => abs(z) <= COURT.kitchen + 0.02;

/** true if a volley now would be a fault */
const mustBounce = (s, i) => s[G.bounces] === 0 && (s[G.hits] <= 2 || inKitchen(s[pl(i, P.z)]));
const canPlay = (s, i) => s[G.phase] === RALLY && s[G.hitter] >= 0 && teamOf(s[G.hitter]) !== teamOf(i) && s[G.bounces] < 2;

function launch(s, i, kind, volley) {
  load(s); const x = b.x, y = b.y, z = b.z, g = signOf(teamOf(i)), q = s[pl(i, P.quality)];
  let ax = s[pl(i, P.aim)], az = s[pl(i, P.aimZ)], tx, tz, time, clear = 0.1, spin = 0;
  const back = max(0, abs(z) - 2), wild = 1 - q;
  if (kind === SOFT) {                                              // dink, or a drop from the back of the court
    tx = ax * 2.15; tz = 1.35 + az * 0.4; time = 0.62 + 0.075 * back + (y > 1.1 ? -0.05 : 0); clear = 0.13; spin = -0.35;
  } else if (kind === LOB) {
    tx = ax * 2.1; tz = 5.75 + az * 0.45; time = 1.5 + 0.02 * back; clear = 1.2; spin = 0.3;
  } else if (y > 1.5 && abs(z) < 5.6) {                              // overhead
    tx = ax * 2.45; tz = 4.4 + az * 1.1; time = 0.3 + 0.042 * abs(z); clear = 0.07; spin = 0.5;
  } else {
    tx = ax * 2.45; tz = 5.35 + az * 0.75; time = 0.52 + 0.05 * back + (y < 0.6 ? 0.08 : 0); clear = 0.09; spin = 1;
  }
  if (!ax) tx = clamp(-x * 0.25 + spread(s) * 0.5, -1.2, 1.2);
  time *= 1 + 0.16 * wild;
  solve(x, y, z, tx, -g * tz, time, clear, spin);
  const e = wild * (0.45 + 0.75 * wild);                            // poor timing sprays the ball
  const power = 1 + spread(s) * 0.42 * e, side = spread(s) * 3.4 * e, up = spread(s) * 2.6 * e;
  s[G.vx] = aimed.vx * power + side; s[G.vy] = aimed.vy + up; s[G.vz] = aimed.vz * power; s[G.spin] = aimed.spin;
  trace(x, y, z, s[G.vx], s[G.vy], s[G.vz], s[G.spin]);
  s[G.landX] = land.x; s[G.landZ] = land.z; s[G.landT] = s[G.tick] + land.t;
  s[G.hitter] = i; s[G.hits]++; s[G.bounces] = 0; s[G.rally]++;
}

function swing(s, i, kind) {
  const p = PLAYERS + i * PSIZE, volley = s[G.bounces] === 0, g = signOf(teamOf(i));
  s[p + P.swing] = 0; s[p + P.kind] = kind; s[p + P.cx] = s[G.bx]; s[p + P.cy] = s[G.by]; s[p + P.cz] = s[G.bz];
  s[p + P.hand] = (s[G.bx] - s[p + P.x]) * g >= -0.12 ? 1 : -1;      // right-handed: forehand or backhand
  s[p + P.shot] = 0; s[p + P.charge] = 0;
  event(s, EV.HIT, i, kind + (volley ? 1 : 0) + (s[p + P.quality] > 0.93 ? 2 : 0));
  const box = s[G.hits] === 1 && doubles(s) && s[p + P.court] !== s[pl(s[G.server], P.court)];
  if (box) return finish(s, 1 - teamOf(i), WHY.WRONG);
  if (volley && s[G.hits] <= 2) return finish(s, 1 - teamOf(i), WHY.TWO_BOUNCE);
  if (volley && inKitchen(s[p + P.z])) return finish(s, 1 - teamOf(i), WHY.KITCHEN);
  launch(s, i, kind, volley); s[p + P.volley] = volley ? 26 : 0;
  for (let j = 0; j < 4; j++) { s[pl(j, P.plan)] = 0; s[pl(j, P.think)] = 0; if (teamOf(j) === teamOf(i)) s[pl(j, P.shot)] = 0; }
}

/** Distance from the net where a serve lands: too soft drops into the kitchen, too hard flies out. */
export const serveDepth = power => 1.65 + power * 5.2;

function serve(s, i, power) {
  const p = PLAYERS + i * PSIZE, g = signOf(teamOf(i)), side = s[p + P.court] ? -g : g;
  s[G.phase] = RALLY; s[G.timer] = 0;
  s[p + P.swing] = 0; s[p + P.kind] = 0; s[p + P.hand] = 1; s[p + P.cx] = s[G.bx]; s[p + P.cy] = s[G.by]; s[p + P.cz] = s[G.bz]; s[p + P.quality] = 1;
  const wild = abs(power - 0.7) * 0.5, tx = -side * clamp(1.55 + s[p + P.aim] * -side * 1.05, 0.35, 2.75), depth = serveDepth(power);
  solve(s[G.bx], s[G.by], s[G.bz], tx + spread(s) * wild * 0.5, -g * depth, 1.12 - 0.22 * power, 0.16, 0.4);
  s[G.vx] = aimed.vx; s[G.vy] = aimed.vy; s[G.vz] = aimed.vz; s[G.spin] = aimed.spin;
  trace(s[G.bx], s[G.by], s[G.bz], s[G.vx], s[G.vy], s[G.vz], s[G.spin]);
  s[G.landX] = land.x; s[G.landZ] = land.z; s[G.landT] = s[G.tick] + land.t;
  s[G.hitter] = i; s[G.hits] = 1; s[G.bounces] = 0; s[G.rally] = 1; s[p + P.charge] = 0; event(s, EV.SERVE, i);
}

/** Rules for the ball touching the ground. Lines are in, except the kitchen line on a serve. */
function touchGround(s) {
  const x = b.x, z = b.z, hitter = s[G.hitter], team = teamOf(hitter), g = signOf(team), other = 1 - team;
  event(s, EV.BOUNCE, x, z);
  if (s[G.phase] !== RALLY) return;
  if (s[G.bounces] >= 1) { s[G.bounces] = 2; return finish(s, team, WHY.DOUBLE); }
  if (z * g > 0) return finish(s, other, WHY.NET);                    // came down on the hitter's own side
  if (abs(x) > COURT.halfWidth || abs(z) > COURT.halfLength) return finish(s, other, WHY.OUT);
  if (s[G.hits] === 1) {
    const side = s[pl(hitter, P.court)] ? -g : g;
    if (x * side > 0 || abs(z) <= COURT.kitchen) return finish(s, other, WHY.SERVE_BOX);
  }
  s[G.bounces] = 1;
}

function moveBall(s) {
  load(s);
  for (let k = 0; k < SUB; k++) {
    const z = b.z, y = b.y, x = b.x; fly();
    if (z * b.z <= 0 && z !== b.z && abs(x) < COURT.netHalf) {
      const f = z / (z - b.z), hy = y + (b.y - y) * f, top = netHeight(x);
      if (hy < top - 0.02) { b.z = z > 0 ? 0.05 : -0.05; b.vz *= -0.12; b.vx *= 0.25; b.vy *= 0.2; event(s, EV.NET); }
      else if (hy < top + 0.045) { b.vy = max(b.vy, 0) * 0.5 + 1.1; b.vz *= 0.42; b.vx *= 0.6; b.y = max(b.y, top + 0.04); event(s, EV.CORD); }   // net cord: play on
    }
    if (b.y <= COURT.ball && b.vy < 0) {
      const live = s[G.phase] === RALLY; bounce(); touchGround(s);
      if (!live && abs(b.vy) < 0.5) b.vy = 0;
    }
    if (abs(b.x) > 7.4) { b.x = b.x > 0 ? 7.4 : -7.4; b.vx *= -0.4; }     // the houses along the street
    if (abs(b.z) > 24) { b.vz = 0; b.vx = 0; }
  }
  store(s);
  if (s[G.phase] !== RALLY) return;
  const team = teamOf(s[G.hitter]);
  for (let i = 0; i < 4; i++) {                                       // a ball that hits a player who is not swinging
    const p = PLAYERS + i * PSIZE; if (!s[p + P.on] || teamOf(i) === team || s[p + P.shot] || s[p + P.on] === CPU) continue;
    const dx = b.x - s[p + P.x], dz = b.z - s[p + P.z];
    if (dx * dx + dz * dz < 0.028 && b.y < 1.62) return finish(s, team, WHY.BODY);
  }
}

// --- players --------------------------------------------------------------------------------------------

function run(s, i, dx, dz, top) {
  const p = PLAYERS + i * PSIZE, g = signOf(teamOf(i)), d = sqrt(dx * dx + dz * dz), k = d > 1 ? top / d : top, a = 0.5;
  const wx = dx * k - s[p + P.vx], wz = dz * k - s[p + P.vz], w = sqrt(wx * wx + wz * wz), f = w > a ? a / w : 1;
  s[p + P.vx] += wx * f; s[p + P.vz] += wz * f;
  s[p + P.x] = clamp(s[p + P.x] + s[p + P.vx] * DT, -5.6, 5.6);
  s[p + P.z] = g * clamp(g * (s[p + P.z] + s[p + P.vz] * DT), 0.42, 11);
}

/** Closest the ball will come to the player on this half tick: hit now if it is about to leave. */
function meet(s, i) {
  const p = PLAYERS + i * PSIZE, dx = s[G.bx] - s[p + P.x], dz = s[G.bz] - s[p + P.z], d = sqrt(dx * dx + dz * dz), y = s[G.by];
  if (d > REACH || y > 2.35) return false;
  const ex = dx + (s[G.vx] - s[p + P.vx]) * DT * 2, ez = dz + (s[G.vz] - s[p + P.vz]) * DT * 2, e = sqrt(ex * ex + ez * ez);
  const g = signOf(teamOf(i)), ahead = -dz * g;                        // how far the ball still is in front of the player
  if (e >= d - 0.004 || ahead < 0.32) return true;
  if (s[G.bounces] === 1 && s[G.vy] < -0.4 && y < 0.62 && d < 1) return true;    // do not let it drop again
  return false;
}

function control(s, i) {
  const p = PLAYERS + i * PSIZE, input = s[p + P.input], pressed = input & ~s[p + P.last]; s[p + P.last] = input; s[p + P.pressed] = pressed;
  let dx = (input & RIGHT ? 1 : 0) - (input & LEFT ? 1 : 0), dz = (input & DOWN ? 1 : 0) - (input & UP ? 1 : 0);
  const g = signOf(teamOf(i)), len = dx && dz ? 0.7071067811865476 : 1;
  s[p + P.aim] = dx; s[p + P.aimZ] = -dz * g;
  if (s[G.phase] === PRESERVE) {
    if (i === s[G.server]) {
      if (s[G.timer] < 40) return;
      if (s[p + P.charge] === 0) { if (pressed & SHOTS) s[p + P.charge] = 1; }
      else if (input & SHOTS) s[p + P.charge]++;
      if (s[p + P.charge] > 0 && !(input & SHOTS)) serve(s, i, power(s[p + P.charge]));
      else if (!s[p + P.charge]) {                                     // shuffle sideways inside the serving area
        const side = s[p + P.court] ? -g : g; run(s, i, dx * 0.45, 0, 3); const x = s[p + P.x] * side;
        s[p + P.x] = side * clamp(x, 0.3, 2.7); holdBall(s);
      }
      return;
    }
    run(s, i, dx * len, dz * len, 3.2); return;
  }
  if (s[G.phase] !== RALLY) { run(s, i, dx * len * 0.5, dz * len * 0.5, 3); return; }
  if (pressed & SHOTS) {
    s[p + P.shot] = pressed & DRIVE ? DRIVE : pressed & LOB ? LOB : SOFT; s[p + P.since] = 0;
    if (canPlay(s, i) && mustBounce(s, i)) {                            // pressed at the last moment: a real, and faulty, volley
      const ex = s[G.bx] - s[p + P.x], ez = s[G.bz] - s[p + P.z];
      s[p + P.prep] = ex * ex + ez * ez < 1.1 && s[G.by] > 0.5 ? 1 : 0;
    } else s[p + P.prep] = 0;
  }
  const waiting = s[p + P.shot] > 0;
  let top = input & RUN ? 5.3 : 4.1; if (s[p + P.swing] < 14) top *= 0.55;
  if (waiting && canPlay(s, i)) {                                      // small steps towards the ball
    const near = intercept(s, i);
    if (near) {
      const mx = spot.x - s[p + P.x], mz = spot.z - s[p + P.z], m = sqrt(mx * mx + mz * mz), help = m < 1.7 ? 0.75 : 0.3;
      if (m > 0.05) { const k = min(1, m * 3) / m; dx = dx * len * 0.45 + mx * k * help; dz = dz * len * 0.45 + mz * k * help; run(s, i, dx, dz, top); }
      else run(s, i, 0, 0, top);
    } else run(s, i, dx * len, dz * len, top);
  } else run(s, i, dx * len, dz * len, top);
}
/** Serve meter: up and down again, 0..1. */
export const power = charge => { const k = charge % 104; return min(1, (k < 52 ? k : 104 - k) / 50); };

/** After every player moved: hit the ball if somebody can and wants to. */
function strike(s) {
  if (s[G.phase] !== RALLY) return;
  let who = -1, near = 9;
  for (let i = 0; i < 4; i++) {
    const p = PLAYERS + i * PSIZE; if (!s[p + P.on]) continue;
    if (s[p + P.shot]) {
      s[p + P.since]++;
      if (s[p + P.since] > 100 && !(s[p + P.input] & SHOTS)) { s[p + P.shot] = 0; continue; }
      if (!canPlay(s, i) || (mustBounce(s, i) && !s[p + P.prep]) || !meet(s, i)) continue;
      const dx = s[G.bx] - s[p + P.x], dz = s[G.bz] - s[p + P.z], d = dx * dx + dz * dz;
      if (d < near) { near = d; who = i; }
    }
  }
  if (who < 0) return;
  const p = PLAYERS + who * PSIZE, d = sqrt(near), v = sqrt(s[p + P.vx] * s[p + P.vx] + s[p + P.vz] * s[p + P.vz]);
  if (s[p + P.on] === HUMAN) {                                         // preparing early, balance and a comfortable distance
    const t = s[p + P.since]; let q = t < 5 ? 0.62 : t < 12 ? 0.8 : t <= 40 ? 1 : 0.88;
    q -= max(0, d - 0.85) * 0.55 + max(0, v - 4) * 0.06; s[p + P.quality] = clamp(q, 0.35, 1);
  }
  swing(s, who, s[p + P.shot]);
}

// --- computer players ------------------------------------------------------------------------------------

const spot = {x: 0, z: 0, t: 0, y: 0, volley: false};
const SKILL = [{react: 20, speed: 3.4, quality: 0.76, luck: 0.24}, {react: 13, speed: 4, quality: 0.8, luck: 0.19}, {react: 8, speed: 4.7, quality: 0.92, luck: 0.085}];

/** Best place and time to meet the ball: fills `spot`, returns false if nobody could reach it. */
function intercept(s, i) {
  const p = PLAYERS + i * PSIZE, g = signOf(teamOf(i)), px = s[p + P.x], pz = s[p + P.z];
  const speed = s[p + P.on] === CPU ? SKILL[s[G.level]].speed : 4.6; let bounces = s[G.bounces], best = 1e9;
  load(s);
  for (let t = 1; t < 170; t++) {
    for (let k = 0; k < SUB; k++) { fly(); if (b.y <= COURT.ball && b.vy < 0) { bounce(); bounces++; } }
    if (bounces >= 2) break;
    if (b.z * g < 0.15 || b.y > 2.1 || b.y < 0.16) continue;
    const volley = bounces === 0; if (volley && s[G.hits] <= 2) continue;
    // stand beside the ball: forehand if it passes on the right, slightly in front of the body
    const hand = (b.x - px) * g >= -0.25 ? 1 : -1, x = b.x - hand * g * 0.62; let z = b.z + g * 0.3;
    if (volley && z * g <= COURT.kitchen + 0.12) z = g * (COURT.kitchen + 0.14);
    if (volley && abs(b.z - z) > 0.95) continue;
    z = g * clamp(z * g, 0.5, 10.5);
    const d = sqrt((x - px) * (x - px) + (z - pz) * (z - pz)), late = max(0, d - 0.3 - speed * t * DT);
    const height = volley ? abs(b.y - 1.15) * 0.35 : abs(b.y - 0.72) * 0.55;
    const cost = late * 9 + height + t * 0.0045 + d * 0.1;
    if (cost < best) { best = cost; spot.x = x; spot.z = z; spot.t = t; spot.y = b.y; spot.volley = volley; spot.late = late; }
  }
  return best < 1e9;
}

/** Would the ball land out? Good players let it go. */
function goingOut(s, margin) {
  if (s[G.bounces]) return false;
  const x = s[G.landX], z = s[G.landZ];
  if (s[G.hits] === 1) { const i = s[G.hitter], g = signOf(teamOf(i)), side = s[pl(i, P.court)] ? -g : g; if (x * side > margin || abs(z) < COURT.kitchen - margin) return true; }
  return abs(x) > COURT.halfWidth + margin || abs(z) > COURT.halfLength + margin;
}

function taker(s, team) {                                             // which partner plays this ball
  const a = team * 2, c = a + 1; if (!s[pl(c, P.on)]) return a; if (!s[pl(a, P.on)]) return c;
  if (s[G.hits] === 1) return s[pl(a, P.court)] === s[pl(s[G.server], P.court)] ? a : c;
  const cost = i => { const ok = intercept(s, i); if (!ok) return 99; const x = spot.x - s[pl(i, P.x)], z = spot.z - s[pl(i, P.z)]; return spot.late * 10 + sqrt(x * x + z * z); };
  const ca = cost(a) - (s[pl(a, P.on)] === HUMAN ? 0.35 : 0), cc = cost(c) - (s[pl(c, P.on)] === HUMAN ? 0.35 : 0);
  return ca <= cc ? a : c;
}

function choose(s, i) {                                               // shot and target
  const p = PLAYERS + i * PSIZE, team = teamOf(i), g = signOf(team), z = abs(spot.z), y = spot.y, r = random(s), r2 = random(s), level = s[G.level];
  let kind = DRIVE, depth = 0;
  const foes = [2 - team * 2, 3 - team * 2].filter(j => s[pl(j, P.on)]);
  const foesBack = foes.every(j => abs(s[pl(j, P.z)]) > 4.2), foesUp = foes.every(j => abs(s[pl(j, P.z)]) < 3.4);
  if (s[G.hits] === 1) { kind = r < 0.78 ? DRIVE : LOB; depth = 0.7; }
  else if (z < 3.4) {
    if (y > 1.25) { kind = DRIVE; depth = r2 < 0.5 ? 1 : -0.6; }
    else if (y > 0.95 - min(0.3, s[G.rally] * 0.012) && r < 0.3 + 0.12 * level + s[G.rally] * 0.01) kind = DRIVE;
    else if (foesUp && r > 0.92) { kind = LOB; depth = 0.6; }
    else if (foesBack && y > 0.7 && r < 0.55) { kind = DRIVE; depth = 1; }
    else kind = SOFT;
  } else if (y > 1.4) kind = DRIVE;
  else if (foesUp) kind = r < 0.5 + 0.08 * level ? SOFT : r < 0.9 ? DRIVE : LOB;
  else kind = r < 0.7 ? DRIVE : r < 0.86 ? SOFT : LOB;
  // aim at the wider gap, not always
  let best = 0, gap = -1;
  for (const c of [-1, -0.5, 0.5, 1]) { const x = c * 2.4; let d = 9; for (const j of foes) d = min(d, abs(s[pl(j, P.x)] - x)); d += random(s) * (2.2 - 0.5 * level); if (d > gap) { gap = d; best = c; } }
  s[p + P.planX] = best; s[p + P.planZ] = depth; return kind;
}

function think(s, i) {
  const p = PLAYERS + i * PSIZE, team = teamOf(i), g = signOf(team), skill = SKILL[s[G.level]];
  if (s[G.phase] === PRESERVE) {
    if (i === s[G.server] && s[G.timer] > 80 + s[p + P.think]) {
      if (!s[p + P.think]) { s[p + P.think] = 1 + Math.floor(random(s) * 40); s[p + P.aim] = random(s) < 0.4 ? 0 : random(s) < 0.5 ? -0.8 : 0.8; return; }
      const wide = 0.045 + 0.05 * (2 - s[G.level]); serve(s, i, clamp(0.72 + spread(s) * wide * 2.2, 0.2, 1));
    }
    return;
  }
  if (s[G.phase] !== RALLY) { run(s, i, 0, 0, 2); return; }
  const mine = s[G.hitter] >= 0 && teamOf(s[G.hitter]) !== team;
  if (mine) {
    if (s[p + P.think] < skill.react) s[p + P.think]++;
    else if (!s[p + P.plan]) {
      s[p + P.plan] = 1;
      if (taker(s, team) === i && !(goingOut(s, 0.14 + skill.luck * spread(s)) && s[G.hits] > 0) && intercept(s, i)) {
        const kind = choose(s, i); s[p + P.plan] = kind; s[p + P.tt] = s[G.tick] + spot.t; s[p + P.tx] = spot.x; s[p + P.tz] = spot.z;
        const fast = sqrt(s[G.vx] * s[G.vx] + s[G.vz] * s[G.vz]);          // fast, low and far balls are harder
        s[p + P.quality] = clamp(skill.quality + spread(s) * skill.luck - spot.late * 0.3 - max(0, fast - 7) * 0.03 * (1.6 - 0.4 * s[G.level])
          - max(0, 0.5 - spot.y) * 0.4 - max(0, 34 - spot.t) * 0.011 - min(0.3, s[G.rally] * 0.0065) - (random(s) < 0.09 - 0.03 * s[G.level] ? 0.35 : 0), 0.15, 1);
      }
    }
    if (s[p + P.plan] > 1) {
      if (s[G.tick] % 6 === i && s[p + P.tt] - s[G.tick] > 8 && intercept(s, i)) { s[p + P.tt] = s[G.tick] + spot.t; s[p + P.tx] = spot.x; s[p + P.tz] = spot.z; }
      if (s[p + P.tt] - s[G.tick] < 22 && !s[p + P.shot]) { s[p + P.shot] = s[p + P.plan]; s[p + P.since] = 0; s[p + P.prep] = 0; }
      s[p + P.aim] = s[p + P.planX]; s[p + P.aimZ] = s[p + P.planZ];
      return walkTo(s, i, s[p + P.tx], s[p + P.tz], skill.speed);
    }
  } else s[p + P.plan] = 0;
  // hold a position: at the kitchen line as soon as the rules and the last shot allow it
  const partner = i ^ 1, serving = team === s[G.team]; let side = s[p + P.court] ? -g : g;
  if (s[pl(partner, P.on)]) { const px = s[pl(partner, P.x)]; if (abs(px) > 0.7) side = px > 0 ? -1 : 1; } else side = 0;
  const forward = serving ? s[G.hits] >= 3 : s[G.hits] >= 2 || s[p + P.court] !== s[pl(s[G.server], P.court)];
  let hz = forward ? COURT.kitchen + 0.3 : 7.05;
  if (!s[G.doubles]) hz = forward && s[G.hits] >= 3 && abs(s[G.landZ]) < 3.6 ? COURT.kitchen + 0.5 : forward ? 5.2 : 7.05;
  if (mine && s[G.landT] - s[G.tick] > 45 && abs(s[G.landZ]) > 5) hz = max(hz, 5.4);     // a lob: drop back
  const follow = s[G.phase] === RALLY ? s[G.bx] : 0, hx = side ? side * 1.45 + follow * 0.28 : follow * 0.35;
  walkTo(s, i, clamp(hx, -2.9, 2.9), g * hz, skill.speed * 0.86);
}

function walkTo(s, i, x, z, top) {
  const p = PLAYERS + i * PSIZE, dx = x - s[p + P.x], dz = z - s[p + P.z], d = sqrt(dx * dx + dz * dz);
  if (s[p + P.swing] < 12) top *= 0.5;
  if (d < 0.04) return run(s, i, 0, 0, top);
  const k = min(1, d * 3.2) / d; run(s, i, dx * k, dz * k, top);
}

// --- one tick ----------------------------------------------------------------------------------------------

export function setInput(s, i, bits) { s[pl(i, P.input)] = bits; }

export function step(s) {
  s[G.tick]++; s[G.timer]++;
  for (let i = 0; i < 4; i++) {
    const p = PLAYERS + i * PSIZE; if (!s[p + P.on]) continue;
    if (s[p + P.swing] < 99) s[p + P.swing]++;
    if (s[p + P.on] === HUMAN) control(s, i); else think(s, i);
    if (s[p + P.volley] > 0 && s[G.phase] === RALLY) {                  // momentum after a volley counts too
      s[p + P.volley]--;
      if (inKitchen(s[p + P.z])) {
        if (s[p + P.on] === CPU || !(s[p + P.input] & (UP | DOWN))) { const g = signOf(teamOf(i)); s[p + P.z] = g * (COURT.kitchen + 0.05); s[p + P.vz] = 0; }
        else finish(s, 1 - teamOf(i), WHY.MOMENTUM);
      }
    }
  }
  strike(s);
  if (s[G.phase] === PRESERVE) {
    if (s[G.timer] > 640 && !s[G.practice]) finish(s, 1 - s[G.team], WHY.TIME);           // ten seconds to serve
  } else moveBall(s);
  if (s[G.phase] === POINT && s[G.timer] > 125) setup(s);
  if (s[G.phase] === OVER) again(s);
}

function again(s) {                                                    // rematch once every human has pressed a shot
  if (s[G.timer] < 90 || s[G.why] === WHY.LEFT) return;
  let need = 0;
  for (let team = 0; team < 2; team++) {
    let human = false;
    for (let i = team * 2; i < team * 2 + 2; i++) if (s[pl(i, P.on)] === HUMAN) { human = true; if (s[pl(i, P.pressed)] & SHOTS) s[G.ready0 + team] = 1; }
    if (human && !s[G.ready0 + team]) need++;
  }
  if (!need) start(s);
}

