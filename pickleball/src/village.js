// What makes the street a village one: the gate, bamboo, areca palms, haystacks, the tournament
// banner, and the people who came to watch. All of it goes into the one street mesh.
import {MAT as A, rng} from './street.js';

const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255], shade = (c, k) => c.map(v => Math.max(0, Math.min(255, v * k))), WHITE = [255, 255, 255];
export const BANNER = 'GIẢI PICKLEBALL THÔN LẦM 2026';

/** A flat blade seen from both sides, curved through the given points. */
function blade(m, pts, widths, side, col) {
  for (let i = 0; i + 1 < pts.length; i++) { const p = (q, w, e) => [q[0] + side[0] * w * e, q[1] + side[1] * w * e, q[2] + side[2] * w * e], a = p(pts[i], widths[i], -1), b = p(pts[i], widths[i], 1), c = p(pts[i + 1], widths[i + 1], 1), d = p(pts[i + 1], widths[i + 1], -1), k = shade(col, 0.86 + 0.14 * i / pts.length); m.quad(a, b, c, d, k, A.PLAIN, undefined, 0, [0, 1, 0]); m.quad(b, a, d, c, shade(k, 0.8), A.PLAIN, undefined, 0, [0, -0.6, 0]); }
}

export function village(m, atlas, tools) {
  const r = rng(71), {leaf, plant, wire} = tools, sign = (a, b, c, d, name) => m.quad(a, b, c, d, WHITE, A.ATLAS, atlas.at(name)), pick = a => a[r() * a.length | 0];

  function areca(x, z, h, y = 0) {
    const rings = []; for (let i = 0; i <= 8; i++) rings.push([0.11 - 0.035 * i / 8, h * i / 8]); m.lathe(x, y, z, rings, hex(0xb7ac94), A.BARK, 8); m.lathe(x, y + h, z, [[0.09, 0], [0.12, 0.25], [0.07, 0.75]], hex(0x7fa24a), A.WALL, 8);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + r(), c = Math.cos(a), s = Math.sin(a), L = 1.5 + r() * 0.4, top = y + h + 0.7, at = k => [x + c * L * k, top + 0.75 * k - 1.35 * k * k, z + s * L * k], spine = [0, 0.33, 0.66, 1].map(at); m.tube(spine, [0.03, 0.022, 0.015, 0.006], hex(0x6d8f3c), A.PLAIN, 3);
      for (let j = 1; j < 9; j++) for (const e of [-1, 1]) { const q = at(j / 8.5), l = 0.5 * (1 - 0.45 * j / 9), tip = [q[0] - s * e * l + c * 0.18, q[1] - 0.24, q[2] + c * e * l + s * 0.18]; blade(m, [q, tip], [0.045, 0.012], [c, 0, s], pick([hex(0x6c9a3d), hex(0x86ad48), hex(0x587f38)])); } }
    for (let i = 0; i < 7; i++) m.ball(x + (r() - 0.5) * 0.4, y + h - 0.12 - r() * 0.3, z + (r() - 0.5) * 0.4, 0.06, hex(0xe08a2e), A.WALL, 6);
  }
  function banana(x, z, h, y = 0) {
    m.lathe(x, y, z, [[0.17, 0], [0.13, h * 0.5], [0.09, h]], hex(0x9db05a), A.BARK, 8);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + r() * 0.5, c = Math.cos(a), s = Math.sin(a), L = 1.5 + r() * 0.6, up = 0.9 + r() * 0.8, pts = [], w = []; for (let k = 0; k <= 5; k++) { const q = k / 5; pts.push([x + c * L * q, y + h + up * q - 1.35 * q * q, z + s * L * q]); w.push([0.04, 0.2, 0.27, 0.27, 0.2, 0.02][k]); } blade(m, pts, w, [-s, 0, c], pick([hex(0x7fae3f), hex(0x94bf4c), hex(0x5f9440)])); }
  }
  function bamboo(x, z, h, y = 0) {
    for (let i = 0; i < 13; i++) { const a = r() * 6.283, q = r() * 0.7, bx = x + Math.cos(a) * q, bz = z + Math.sin(a) * q, H = h * (0.75 + r() * 0.35), lean = 0.6 + r() * 1.5, pts = [], rad = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push([bx + Math.cos(a) * lean * t * t * t, y + H * t * (1 - 0.06 * t), bz + Math.sin(a) * lean * t * t * t]); rad.push(0.055 * (1 - 0.7 * t)); } m.tube(pts, rad, pick([hex(0x9bb14e), hex(0x7f9c42), hex(0xb9b55c)]), A.BARK, 5);
      for (let k = 0; k < 15; k++) { const t = 0.42 + r() * 0.6, f = Math.min(5.99, t * 6), g = f | 0, p = pts[g], o = pts[Math.min(6, g + 1)], b = f - g; leaf(p[0] + (o[0] - p[0]) * b + (r() - 0.5) * 0.9, p[1] + (o[1] - p[1]) * b + (r() - 0.5) * 0.4, p[2] + (o[2] - p[2]) * b + (r() - 0.5) * 0.9, 0.5 + r() * 0.3, pick([hex(0x8aa84a), hex(0x6d9443), hex(0xa4b85a)]), [Math.cos(a) * 0.4, 0.9, Math.sin(a) * 0.4]); } }
  }
  const haystack = (x, z, k = 1, y = 0) => { m.lathe(x, y, z, [[1.15 * k, 0], [1.3 * k, 0.5 * k], [1.22 * k, 1.2 * k], [0.8 * k, 2 * k], [0.25 * k, 2.6 * k], [0.05, 2.75 * k]], hex(0xd9b154), A.BARK, 14); m.tube([[x, y + 2.6 * k, z], [x, y + 3.2 * k, z]], 0.05, hex(0x8a6a42), A.BARK, 5); };
  const jar = (x, z, y) => { m.lathe(x, y, z, [[0.24, 0], [0.38, 0.25], [0.4, 0.5], [0.28, 0.78], [0.31, 0.84], [0.26, 0.84], [0.25, 0.7], [0, 0.7]], hex(0x8d4f31), A.WALL, 12); };
  function hen(x, z, a, c) { const f = Math.cos(a), s = Math.sin(a), y = tools.CURB * (Math.abs(x) > tools.ROAD ? 1 : 0); m.ball(x, y + 0.2, z, 0.12, c, A.WALL, 8, 0.85); m.tube([[x + f * 0.07, y + 0.24, z + s * 0.07], [x + f * 0.15, y + 0.38, z + s * 0.15]], [0.07, 0.045], c, A.WALL, 6); m.ball(x + f * 0.16, y + 0.4, z + s * 0.16, 0.05, c, A.WALL, 6); m.ball(x + f * 0.16, y + 0.455, z + s * 0.16, 0.025, hex(0xd8342a), A.WALL, 5); m.tube([[x + f * 0.2, y + 0.39, z + s * 0.2], [x + f * 0.25, y + 0.38, z + s * 0.25]], [0.018, 0.003], hex(0xeaa52f), A.WALL, 4); m.tube([[x - f * 0.08, y + 0.24, z - s * 0.08], [x - f * 0.2, y + 0.4, z - s * 0.2]], [0.07, 0.02], shade(c, 0.5), A.WALL, 5); for (const e of [-0.04, 0.04]) m.tube([[x - s * e, y, z + f * e], [x - s * e, y + 0.13, z + f * e]], 0.01, hex(0xeaa52f), A.WALL, 3); }

  /** A garden behind a low brick wall, in place of a house. */
  function garden(s, z0, z1, k) {
    const x = s * 10.1, w = z1 - z0, brick = pick([hex(0xc07a55), hex(0xd8c79c), hex(0xb9694a)]); m.box(x, 0, z0, x + s * 0.18, 1.05, z1, brick, A.WALL, 2); m.box(x - s * 0.05, 1.05, z0, x + s * 0.23, 1.14, z1, shade(brick, 1.2), A.WALL); for (const z of [z0 + 0.12, z1 - 0.12]) m.box(x - s * 0.08, 0, z - 0.16, x + s * 0.28, 1.4, z + 0.16, shade(brick, 1.08), A.WALL, 2);
    if (k % 3 === 0) { bamboo(s * 12.2, z0 + w * 0.5, 8.5); jar(s * 9.4, z0 + 0.7, 0.15); } else if (k % 3 === 1) { areca(s * 11.4, z0 + w * 0.25, 6.4 + r()); areca(s * 12.4, z0 + w * 0.75, 7.4 + r()); banana(s * 11.6, z0 + w * 0.6, 2.2); } else { banana(s * 11.3, z0 + w * 0.3, 2.3); banana(s * 12.3, z0 + w * 0.8, 2.9); haystack(s * 14.2, z0 + w * 0.5, 1); }
    for (let i = 0; i < 3; i++) plant(x - s * 0.5, 0.15, z0 + 0.5 + r() * (w - 1), 0.5 + r() * 0.5, r() < 0.6);
  }

  // fields and bamboo hedges behind the houses
  for (const s of [-1, 1]) { const a = s < 0 ? -90 : 13.9, b = s < 0 ? -13.9 : 90; for (let i = 0; i < 12; i++) { const z = -74 + i * 12.4; m.quad([a, 0.02, z + 12], [b, 0.02, z + 12], [b, 0.02, z], [a, 0.02, z], pick([hex(0x9dbb4e), hex(0x86ab45), hex(0xc9b84f)]), A.PLAIN); m.quad([a, 0.03, z + 12.4], [b, 0.03, z + 12.4], [b, 0.03, z + 12], [a, 0.03, z + 12], hex(0x9a7b4e), A.PLAIN); } for (let i = 0; i < 9; i++) bamboo(s * (22 + r() * 5), -60 + i * 15, 9 + r() * 2); }
  for (const e of [-1, 1]) { for (const [x, z] of [[-13, 70], [13, 69], [-5, 80], [6, 81]]) bamboo(x, e * z, 10); }

  // village gate: two painted pillars, a name beam and a curled tile roof
  for (const e of [-1, 1]) {
    const z = e * 33, wall = hex(0xe9c477), trim = hex(0xf6ecd2), red = hex(0xb8302a); for (const s of [-1, 1]) { m.box(s * 6.9, 0, z - 0.6, s * 8.2, 5.2, z + 0.6, wall, A.WALL, 3); m.box(s * 6.78, 0, z - 0.72, s * 8.32, 0.7, z + 0.72, shade(wall, 0.7), A.WALL, 2); m.box(s * 6.78, 4.9, z - 0.72, s * 8.32, 5.2, z + 0.72, trim, A.WALL); for (const q of [1, -1]) { const a = [s * 7.55 - q * 0.36, 1.2, z + q * 0.61], b = [s * 7.55 + q * 0.36, 1.2, z + q * 0.61]; sign(a, b, [b[0], 3.9, b[2]], [a[0], 3.9, a[2]], s * q < 0 ? 'cau1' : 'cau2'); } }
    m.box(-8.3, 5.2, z - 0.55, 8.3, 6.75, z + 0.55, wall, A.WALL, 3); m.box(-8.4, 6.7, z - 0.7, 8.4, 6.9, z + 0.7, trim, A.WALL); for (const q of [1, -1]) sign([-3.3 * q, 5.27, z + q * 0.57], [3.3 * q, 5.27, z + q * 0.57], [3.3 * q, 6.67, z + q * 0.57], [-3.3 * q, 6.67, z + q * 0.57], 'cong');
    const roof = (x0, x1, y, h, d) => { const N = 14; for (let i = 0; i < N; i++) { const c = k => { const t = Math.abs(k / N * 2 - 1); return [x0 + (x1 - x0) * k / N, 0.55 * t ** 5]; }, [xa, ya] = c(i), [xb, yb] = c(i + 1); for (const q of [1, -1]) { const p = [[xa, y + ya, z + q * d], [xb, y + yb, z + q * d], [xb, y + h + yb * 0.6, z], [xa, y + h + ya * 0.6, z]]; q > 0 ? m.quad(...p, hex(0xbf5432), A.TILE, [0, 0, xb - xa, 2]) : m.quad(p[1], p[0], p[3], p[2], hex(0xbf5432), A.TILE, [0, 0, xb - xa, 2]); m.quad(p[1], p[0], [xa, y + ya - 0.12, z], [xb, y + yb - 0.12, z], hex(0x7a4630), A.PLAIN); } m.tube([[xa, y + h + ya * 0.6, z], [xb, y + h + yb * 0.6, z]], 0.11, red, A.WALL, 6); } }; roof(-9.1, 9.1, 6.85, 1.0, 1.3);
    m.box(-2.6, 7.4, z - 0.4, 2.6, 8.5, z + 0.4, wall, A.WALL, 3); roof(-3.3, 3.3, 8.45, 0.8, 1.0); m.ball(0, 9.5, z, 0.22, hex(0xf2c23c), A.WALL, 10);
  }

  // the tournament banner behind each baseline, tied to bamboo poles, and a long one along the shops
  const strip = (a, b, y0, y1, sag, bow, name) => { const N = 16, [u0, v0, u1, v1] = atlas.at(name), at = (k, y) => { const s = 4 * k * (1 - k), nx = b[1] - a[1], nz = a[0] - b[0], l = Math.hypot(nx, nz), w = bow * s + 0.05 * Math.sin(k * 19); return [a[0] + (b[0] - a[0]) * k + nx / l * w, y - sag * s, a[1] + (b[1] - a[1]) * k + nz / l * w]; };
    for (let i = 0; i < N; i++) { const p = i / N, q = (i + 1) / N, U = k => u0 + (u1 - u0) * k; m.quad(at(p, y0), at(q, y0), at(q, y1), at(p, y1), WHITE, A.ATLAS, [U(p), v0, U(q), v1]); m.quad(at(q, y0), at(p, y0), at(p, y1), at(q, y1), WHITE, A.ATLAS, [U(1 - q), v0, U(1 - p), v1]); } };
  for (const e of [-1, 1]) { const z = e * 9.9; for (const s of [-1, 1]) { const x = s * 6.25; m.tube([[x, 0, z], [x, 2.6, z], [x + s * 0.05, 5.4, z]], [0.07, 0.06, 0.045], hex(0xb9a552), A.BARK, 7); for (const y of [2.97, 4.58]) wire([x, y + 0.03, z], [s * 5.6, y - 0.04, z], 0, 0.014, hex(0xe9dcc0)); } strip([-5.6, z], [5.6, z], 2.95, 4.56, 0.12, 0.12, 'bang'); }
  for (const z of [-4.9, 4.9]) m.tube([[-6.75, 0, z], [-6.75, 4.4, z]], [0.065, 0.05], hex(0xb9a552), A.BARK, 7); strip([-6.75, 4.85], [-6.75, -4.85], 2.85, 4.24, 0.1, 0, 'bang');

  // greenery and straw close to the court
  areca(-9.2, -13.6, 6.2, 0.15); areca(9.2, -9.6, 6.6, 0.15); areca(-9.2, 8.2, 6, 0.15); areca(9.2, 15.6, 6.4, 0.15); banana(8.9, -16.4, 2.4, 0.15); banana(-8.9, -16.6, 2.2, 0.15); banana(-8.9, 15.4, 2.3, 0.15); haystack(-8.2, -19.6, 0.72, 0.15); haystack(8.2, -21.4, 0.72, 0.15); haystack(-8.2, 20.2, 0.72, 0.15); jar(-9.2, -15, 0.15); jar(9.1, -14.8, 0.15);
  for (const [x, z, a, c] of [[7.3, -9.2, 2.6, 0xb5562a], [6.2, -10.6, 0.5, 0xf0e6d2], [-6.9, -10.4, 1.1, 0xb5562a], [-7.2, 9.9, -0.6, 0xf0e6d2], [6.6, 10.6, 3.6, 0x8a3f22]]) hen(x, z, a, hex(c));
  return {garden, haystack};
}

// --- the people who came to watch -----------------------------------------------------------------------
const SKIN = [0xf0c39c, 0xe8b48a, 0xdba274, 0xf4cda8].map(hex), HAIR = [0x1d1719, 0x2a1c19, 0x33211b].map(hex), DRESS = [0xd8344a, 0xf0a63a, 0x2f8f8a, 0xe77fa0, 0x7a56a8, 0x3f78c0, 0xf3ead6, 0x4c9a55].map(hex), TOP = [0xe9e2cf, 0xd8532f, 0x2f7f9b, 0xf0b83c, 0x5f8f4a, 0x8a4a78, 0x35506e, 0xc93a3a, 0x9fc3cf].map(hex), LEGS = [0x26262e, 0x39506e, 0x5a4a3c, 0x1c1a20, 0x6a6f78].map(hex);

/** Grown-ups, about as tall as the players. o: {x, z, yaw, look: 'dai' | 'baba' | 'shirt', pose, board, hat, hair, size}. */
function person(m, atlas, r, o) {
  const pick = a => a[r() * a.length | 0], K = (o.size || 1.2), c = Math.cos(o.yaw), s = Math.sin(o.yaw), y0 = o.y || 0, beat = o.pose === 'board' ? 0 : 1 + (r() * 254 | 0), at = (f, y, q) => [o.x + (f * c - q * s) * K, y0 + y * K, o.z + (f * s + q * c) * K], skin = o.skin || pick(SKIN), hair = pick(HAIR), top = o.top || pick(o.look === 'dai' ? DRESS : TOP), dai = o.look === 'dai', man = o.look === 'shirt' && o.man, legs = dai ? hex(0xf6f1e4) : o.look === 'baba' ? hex(0x1d1b22) : pick(LEGS);
  const vert = (f, y, q, nf, ny, nq, col, arm = 0) => { const l = Math.hypot(nf, ny, nq) || 1; return m.vertex(...at(f, y, q), (nf * c - nq * s) / l, ny / l, (nf * s + nq * c) / l, col, A.FOLK, arm, y, beat); };
  const loft = (rings, col, sides = 12) => { let base = -1; rings.forEach(([y, w, d, f = 0], i) => { const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)], slope = (a[1] - b[1]) / ((b[0] - a[0]) || 1e-3), first = m.n; for (let j = 0; j <= sides; j++) { const t = j / sides * 6.2831853, C = Math.cos(t), S = Math.sin(t); vert(f + C * d, y, S * w, C * w / Math.max(d, 0.01), slope, S * d / Math.max(w, 0.01) + S * 0.4, col); } if (base >= 0) for (let j = 0; j < sides; j++) { m.tri(base + j, first + j, first + j + 1); m.tri(base + j, first + j + 1, base + j + 1); } base = first; }); };
  const limb = (pts, rad, col, arm) => { const n = m.n; m.tube(pts.map(p => at(...p)), rad.map(v => v * K), col, A.FOLK, 7, beat); for (let i = n; i < m.n; i++) { m.f[i * 8 + 3] = arm ? Math.floor((i - n) / 8) / (pts.length - 1) : 0; } }, knob = (p, R, col, arm = 0, q = 1) => { const n = m.n; m.ball(...at(...p), R * K, col, A.FOLK, 8, q, beat); for (let i = n; i < m.n; i++) m.f[i * 8 + 3] = arm; };
  const spot = (f, y, q, h, w, col) => { const i = vert(f, y, q, 1, 0, 0, col); for (let j = 0; j <= 8; j++) { const t = j / 8 * 6.2831853; vert(f - 0.004, y + Math.sin(t) * h, q - Math.cos(t) * w, 1, 0, 0, col); } for (let j = 0; j < 8; j++) m.tri(i, i + 1 + j, i + 2 + j); };
  // legs, shoes
  for (const e of [-1, 1]) { limb([[0, dai ? 0.6 : 0.86, e * 0.075], [0.015, 0.45, e * 0.085], [0, 0.06, e * 0.09]], dai ? [0.07, 0.07, 0.075] : man ? [0.092, 0.078, 0.066] : [0.092, 0.075, 0.062], legs); knob([0.035, 0.035, e * 0.09], 0.062, dai ? top : hex(0x3a2c28), 0, 0.6); }
  // body
  if (dai) loft([[0.26, 0.215, 0.135], [0.5, 0.185, 0.125], [0.80, 0.165, 0.115], [0.97, 0.130, 0.095], [1.14, 0.152, 0.110], [1.27, 0.165, 0.095], [1.335, 0.135, 0.075], [1.37, 0.060, 0.058], [1.425, 0.054, 0.054]], top);
  else if (o.look === 'baba') loft([[0.74, 0.185, 0.125], [0.9, 0.165, 0.115], [1.02, 0.150, 0.105], [1.16, 0.160, 0.112], [1.28, 0.170, 0.095], [1.34, 0.130, 0.075], [1.37, 0.062, 0.06]], top);
  else loft([[0.80, man ? 0.175 : 0.170, 0.12], [0.98, man ? 0.180 : 0.150, 0.118], [1.18, man ? 0.200 : 0.162, 0.118], [1.29, man ? 0.205 : 0.168, 0.1], [1.345, 0.14, 0.078], [1.375, 0.066, 0.062]], top);
  loft([[1.36, 0.045, 0.045], [1.47, 0.045, 0.045]], skin, 8);
  // head: hair stands out from the face
  const H = 1.565, N = 14; { let base = -1; for (let i = 0; i <= 9; i++) { const v = -1 + 2 * i / 9, w = Math.sqrt(Math.max(0, 1 - v * v)), first = m.n; for (let j = 0; j <= N; j++) { const t = j / N * 6.2831853, C = Math.cos(t) * w, S = Math.sin(t) * w, jaw = v < 0 ? 1 + v * 0.18 : 1, face = C > 0.3 && v < 0.3 || v < -0.6, k = face ? 1 : 1.1; vert(C * 0.108 * k, H + v * 0.138 * k, S * 0.098 * k * jaw, C, v * 0.8, S, face ? skin : hair); } if (base >= 0) for (let j = 0; j < N; j++) { m.tri(base + j, first + j, first + j + 1); m.tri(base + j, first + j + 1, base + j + 1); } base = first; } }
  for (const e of [-1, 1]) { spot(0.112, H + 0.005, e * 0.038, 0.020, 0.011, hex(0x231a1c)); spot(0.108, H + 0.045, e * 0.040, 0.005, 0.020, hair); } spot(0.111, H - 0.068, 0, 0.009, 0.026, man ? hex(0x9a4a3c) : hex(0xb93a40));
  const h = o.hair || (man ? 'short' : pick(['long', 'long', 'bun', 'tail'])); if (h === 'long') loft([[1.12, 0.035, 0.018, -0.13], [1.22, 0.082, 0.032, -0.128], [1.4, 0.092, 0.036, -0.105], [1.56, 0.092, 0.045, -0.075]], hair, 10); else if (h === 'bun') knob([-0.125, H + 0.03, 0], 0.058, hair); else if (h === 'tail') limb([[-0.09, H + 0.03, 0], [-0.17, H - 0.06, 0], [-0.15, H - 0.24, 0]], [0.045, 0.04, 0.012], hair);
  if (o.hat) { const p = at(-0.005, 0, 0), straw = [241, 220, 166], cone = [[0.27, 1.60], [0.18, 1.69], [0.09, 1.77], [0.005, 1.84]].map(([a, b]) => [a * K, b * K]), n = m.n; m.lathe(p[0], y0, p[2], cone, straw, A.FOLK, 16, 1, 1, beat); m.lathe(p[0], y0 - 0.01, p[2], [...cone].reverse(), [168, 132, 88], A.FOLK, 16, 1, 1, beat); for (let i = n; i < m.n; i++) m.f[i * 8 + 3] = 0; }
  // arms: sleeves to the wrist, short on a T-shirt
  const POSE = {down: [[-0.03, 1.08, 0.215], [0.03, 0.87, 0.2]], clap: [[0.06, 1.09, 0.235], [0.25, 1.21, 0.035]], wave: [[0.05, 1.43, 0.29], [0.04, 1.72, 0.25]], hip: [[-0.07, 1.10, 0.33], [0.02, 0.98, 0.165]], film: [[0.16, 1.16, 0.2], [0.30, 1.47, 0.07]], board: [[0.06, 1.50, 0.30], [0.07, 1.76, 0.27]], fold: [[0.02, 1.08, 0.23], [0.17, 1.03, -0.05]]};
  const both = {clap: ['clap', 'clap'], cheer: ['wave', 'wave'], wave: ['down', 'wave'], film: ['fold', 'film'], board: ['board', 'board'], stand: ['down', 'hip'], fold: ['fold', 'fold'], down: ['down', 'down']}[o.pose || 'down'], sleeve = !(o.look === 'shirt'), wide = man ? 0.2 : 0.16;
  both.forEach((name, i) => { const e = i ? 1 : -1, [b, d] = POSE[name], sh = [0, 1.295, e * wide], el = [b[0], b[1], b[2] * e], ha = [d[0], d[1], d[2] * e], arm = ['clap', 'wave'].includes(name) ? 1 : 0, mid = el.map((v, k) => v * 0.55 + sh[k] * 0.45); if (sleeve) limb([sh, el, ha], [0.058, 0.044, dai ? 0.040 : 0.046], top, arm); else { limb([sh, el, ha], [0.045, 0.038, 0.030], skin, arm); limb([sh, mid], [0.066, 0.062], top); } knob(ha, 0.038, skin, arm); });
  if (o.pose === 'film') { const p = at(0.325, 1.50, 0.055); m.box(p[0] - 0.05, p[1] - 0.1, p[2] - 0.05, p[0] + 0.05, p[1] + 0.12, p[2] + 0.05, hex(0x22242c), A.PLAIN); }
  if (o.pose === 'board') { const q = (f, y, e) => at(f, y, e), W = 0.36, a = 1.76, b = 2.13; m.quad(q(0.10, a, W), q(0.10, a, -W), q(0.10, b, -W), q(0.10, b, W), WHITE, A.ATLAS, atlas.at(o.board)); m.quad(q(0.07, a, -W), q(0.07, a, W), q(0.07, b, W), q(0.07, b, -W), hex(0xd9cfb4), A.PLAIN); }
}

export function crowd(m, atlas, {ROAD, CURB}) {
  const r = rng(2026), pick = a => a[r() * a.length | 0], put = o => person(m, atlas, r, {...o, y: Math.abs(o.x) > ROAD ? CURB : 0}), someone = (x, z, yaw) => { const k = r(), base = {x, z, yaw: yaw + (r() - 0.5) * 0.35, pose: pick(['clap', 'clap', 'cheer', 'wave', 'stand', 'fold', 'film', 'down'])}; put(k < 0.42 ? {...base, look: 'dai', size: 1.16 + r() * 0.07, hat: r() < 0.18} : k < 0.62 ? {...base, look: 'baba', size: 1.12 + r() * 0.07, hat: r() < 0.7} : k < 0.82 ? {...base, look: 'shirt', size: 1.15 + r() * 0.08} : {...base, look: 'shirt', man: 1, size: 1.2 + r() * 0.08}); };
  // welcome team in matching áo dài, with boards
  [['chao', -4.9], ['colen', -3.5], ['thon', 3.5], ['nam', 4.9]].forEach(([board, x], i) => { for (const e of [-1, 1]) put({x: x * e, z: 10.9 * e, yaw: -e * Math.PI / 2, look: 'dai', top: hex(i % 3 ? 0xd8344a : 0xf0b03a), pose: 'board', board, hair: 'long', size: 1.2}); });
  [-5.6, -4.2, 4.4, 5.8].forEach((z, i) => put({x: -5.35, z, yaw: 0, look: 'dai', top: hex(i & 1 ? 0xf0b03a : 0xd8344a), pose: ['board', 'clap', 'clap', 'board'][i], board: i ? 'colen' : 'thon', hair: 'long', size: 1.2})); [-6.9, -5.9].forEach((z, i) => put({x: 5.4, z, yaw: Math.PI, look: 'dai', top: hex(i ? 0xf0b03a : 0xd8344a), pose: i ? 'clap' : 'board', board: 'chao', hair: 'long', size: 1.2}));
  // neighbours: two rows behind each end, one or two along the kerbs
  for (const e of [-1, 1]) for (let row = 0; row < 2; row++) for (let x = -5.7 + row * 0.42; x < 5.9; x += 0.84 + r() * 0.25) someone(x, e * (13.15 + row * 0.85 + r() * 0.2), -e * Math.PI / 2);
  const busy = [[-7.15, -8.7], [-7.15, 8.9], [7.15, -2.7], [7.15, 14.9], [-6.75, -4.9], [-6.75, 4.9], [6.3, 1.65], [6.15, 1.7], [6.1, 0.6], [6.1, 2.8], [5.75, -4.4], [-5.85, -8.3], [-5.8, 8.6], [-8.1, -10.8], [8.1, -13.2], [-8.1, 11.6], [8.1, 12.8]];
  for (const s of [-1, 1]) for (let row = 0; row < 2; row++) for (let z = -11.4 + row * 0.5; z < 11.6; z += 0.95 + r() * 0.5) { const x = s * (7.15 + row * 0.8 + r() * 0.2); if (busy.some(([a, b]) => Math.hypot(a - x, b - z) < 0.75) || (row && r() < 0.35)) continue; someone(x, z, s > 0 ? Math.PI : 0); }
}
