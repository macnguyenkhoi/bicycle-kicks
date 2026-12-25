// A Vietnamese street, built from code: tube houses, shop signs, power lines, trees, food carts.
// Everything ends up in one mesh. Material numbers match the fragment shader in scene.js.

import {village, crowd, BANNER} from './village.js';

export const MAT = {WALL: 0, BARK: 1, CLUMP: 2, LEAF: 3, GROUND: 4, GLASS: 5, TILE: 6, TIN: 7, AWNING: 8, ATLAS: 9, SKY: 10, PLAIN: 11, FLAG: 12, NET: 13, LAMP: 14, PAVE: 15, SHUTTER: 16, FAR: 17, BALL: 18, METAL: 19, STEAM: 20, FOLK: 21};
const STRIDE = 32;

export function rng(seed) { let a = seed | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, a | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hex = h => [h >> 16 & 255, h >> 8 & 255, h & 255];
const shade = (c, k) => c.map(v => Math.max(0, Math.min(255, v * k)));
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

export class Mesh {
  constructor(verts = 400000, tris = 700000) { this.buffer = new ArrayBuffer(verts * STRIDE); this.f = new Float32Array(this.buffer); this.u = new Uint8Array(this.buffer); this.i8 = new Int8Array(this.buffer); this.index = new Uint32Array(tris * 3); this.n = this.t = 0; }
  vertex(x, y, z, nx, ny, nz, c, mat, u = 0, v = 0, extra = 0) {
    const i = this.n++, o = i * 8, b = i * STRIDE; const f = this.f; f[o] = x; f[o + 1] = y; f[o + 2] = z; f[o + 3] = u; f[o + 4] = v;
    this.i8[b + 20] = nx * 127; this.i8[b + 21] = ny * 127; this.i8[b + 22] = nz * 127; this.u[b + 23] = extra;
    this.u[b + 24] = c[0]; this.u[b + 25] = c[1]; this.u[b + 26] = c[2]; this.u[b + 27] = c[3] ?? 255; this.u[b + 28] = mat; return i;
  }
  tri(a, b, c) { this.index[this.t++] = a; this.index[this.t++] = b; this.index[this.t++] = c; }
  /** four corners in order; uv runs a(0,1) b(1,1) c(1,0) d(0,0) unless a rectangle is given */
  quad(a, b, c, d, col, mat, uv = [0, 0, 1, 1], extra = 0, normal) {
    let n = normal; if (!n) { const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; n = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); }
    const i = this.vertex(...a, ...n, col, mat, uv[0], uv[3], extra); this.vertex(...b, ...n, col, mat, uv[2], uv[3], extra); this.vertex(...c, ...n, col, mat, uv[2], uv[1], extra); this.vertex(...d, ...n, col, mat, uv[0], uv[1], extra);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
  }
  box(x0, y0, z0, x1, y1, z1, col, mat = 0, extra = 0, skip = '') {
    if (x0 > x1) [x0, x1] = [x1, x0]; if (z0 > z1) [z0, z1] = [z1, z0]; const L = Math.max(x1 - x0, z1 - z0), uv = [0, 0, L, y1 - y0];
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col, mat, uv, extra);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col, mat, uv, extra);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col, mat, uv, extra);
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col, mat, uv, extra);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], col, mat, [0, 0, x1 - x0, z1 - z0], extra);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], shade(col, 0.8), mat, uv, extra);
  }
  /** tube through points with a radius per point */
  tube(pts, r, col, mat = 0, sides = 6, extra = 0) {
    let base = -1; const R = i => Array.isArray(r) ? r[i] : r;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const l = Math.hypot(...d) || 1; d = d.map(v => v / l);
      let s = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [d[2], 0, -d[0]]; let k = s[0] * d[0] + s[1] * d[1] + s[2] * d[2]; s = s.map((v, j) => v - k * d[j]); k = Math.hypot(...s); s = s.map(v => v / k);
      const t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]], first = this.n;
      for (let j = 0; j <= sides; j++) { const w = j / sides * Math.PI * 2, c = Math.cos(w), e = Math.sin(w), n = [0, 1, 2].map(q => s[q] * c + t[q] * e), rr = R(i); this.vertex(pts[i][0] + n[0] * rr, pts[i][1] + n[1] * rr, pts[i][2] + n[2] * rr, ...n, col, mat, j / sides, i, extra); }
      if (base >= 0) for (let j = 0; j < sides; j++) { this.tri(base + j, first + j + 1, first + j); this.tri(base + j, base + j + 1, first + j + 1); }
      base = first;
    }
  }
  /** upright solid of revolution: profile is [radius, y] pairs */
  lathe(x, y, z, profile, col, mat = 0, sides = 12, sx = 1, sz = 1, extra = 0) {
    let base = -1;
    for (let i = 0; i < profile.length; i++) {
      const a = profile[Math.max(0, i - 1)], b = profile[Math.min(profile.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nr = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, first = this.n;
      for (let j = 0; j <= sides; j++) { const w = j / sides * Math.PI * 2, c = Math.cos(w), s = Math.sin(w); this.vertex(x + c * profile[i][0] * sx, y + profile[i][1], z + s * profile[i][0] * sz, c * nr, ny, s * nr, col, mat, j / sides, i / (profile.length - 1), extra); }
      if (base >= 0) for (let j = 0; j < sides; j++) { this.tri(base + j, first + j, first + j + 1); this.tri(base + j, first + j + 1, base + j + 1); }
      base = first;
    }
  }
  ball(x, y, z, r, col, mat = 0, seg = 10, squash = 1, extra = 0) { const p = []; for (let i = 0; i <= seg / 2; i++) { const a = -Math.PI / 2 + i / (seg / 2) * Math.PI; p.push([Math.cos(a) * r, Math.sin(a) * r * squash]); } this.lathe(x, y, z, p, col, mat, seg, 1, 1, extra); }
  reset() { this.n = this.t = 0; }
  /** Triangles in drawing order: solid (one-sided), two-sided from `solid` on, see-through from `blend` on. */
  done() {
    const kind = i => { const o = i * STRIDE, m = this.u[o + 28]; return m === MAT.NET || (m === MAT.PLAIN && this.u[o + 27] < 255) ? 2 : m === MAT.LEAF || m === MAT.FLAG || m === MAT.SKY || (m === MAT.ATLAS && this.u[o + 23] > 1) ? 1 : 0; };
    const out = new Uint32Array(this.t), ends = []; let k = 0;
    for (let want = 0; want < 3; want++) { for (let i = 0; i < this.t; i += 3) if (kind(this.index[i]) === want) { out[k++] = this.index[i]; out[k++] = this.index[i + 1]; out[k++] = this.index[i + 2]; } ends.push(k); }
    return {vertices: new Uint8Array(this.buffer, 0, this.n * STRIDE), indices: out, solid: ends[0], blend: ends[1], count: k};
  }
}

// --- signs ------------------------------------------------------------------------------------------

/** Paints shop signs, posters and shop interiors into one texture. Returns {canvas, at(name) -> uv rectangle}. */
export function signs(fonts) {
  const W = 2048, H = 2560, canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H; const g = canvas.getContext('2d'), map = {}; let x = 0, y = 0, row = 0; const r = rng(5);
  const cell = (name, w, h, draw) => {
    if (x + w > W) { x = 0; y += row + 6; row = 0; } if (y + h > H) throw Error('sign texture is full');
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); draw(w, h); g.restore(); map[name] = [(x + 1) / W, (y + 1) / H, (x + w - 1) / W, (y + h - 1) / H]; x += w + 6; row = Math.max(row, h);
  };
  const fit = (text, w, size, font, weight = '') => { do { g.font = `${weight} ${size}px ${font}`; size -= 2; } while (g.measureText(text).width > w && size > 8); };
  const wear = (w, h, k = 1) => { for (let i = 0; i < w * h / 900 * k; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '40,25,10' : '255,245,220'},${0.03 + r() * 0.07})`; g.fillRect(r() * w, r() * h, 2 + r() * 30, 1 + r() * 5); } const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(255,240,200,.12)'); v.addColorStop(1, 'rgba(60,30,10,.22)'); g.fillStyle = v; g.fillRect(0, 0, w, h); };
  const board = (name, big, small, bg, fg, sub = '#fff6dc', edge = null, font = fonts.big) => cell(name, 506, 122, (w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); if (edge) { g.strokeStyle = edge; g.lineWidth = 7; g.strokeRect(7, 7, w - 14, h - 14); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; const tall = /[ẤẦẾỀỐỒ]/.test(big), y0 = h * (small ? tall ? 0.49 : 0.43 : 0.54); fit(big, w - 50, small ? tall ? 56 : 72 : 88, font); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillText(big, w / 2 + 3, y0 + 4); g.fillStyle = fg; g.fillText(big, w / 2, y0);   // two accents need headroom
    if (small) { fit(small, w - 70, 27, fonts.text, 'italic 700'); g.fillStyle = sub; g.fillText(small, w / 2, h * 0.83); } wear(w, h);
  });
  board('pho', 'PHỞ BÒ', 'TÁI • NẠM • GẦU • GÂN', '#b4261d', '#ffe26a', '#fff3cf', '#ffd45c'); board('banhmi', 'BÁNH MÌ', 'NÓNG GIÒN • ĐẶC BIỆT', '#f2b233', '#a81f16', '#5b2410', '#a81f16');
  board('cafe', 'CÀ PHÊ', 'SỮA ĐÁ • BẠC XỈU • CỐT DỪA', '#3f2518', '#f3d9a4', '#e9b45f', '#c98d3f'); board('taphoa', 'TẠP HÓA CÔ BA', 'GẠO • MẮM • NƯỚC NGỌT • THẺ CÀO', '#14724f', '#fff1b0', '#d8ffe0');
  board('suaxe', 'SỬA XE', 'VÁ VỎ • BƠM HƠI • THAY NHỚT', '#1f4f9b', '#ffffff', '#ffe26a'); board('hottoc', 'HỚT TÓC', 'NAM NỮ • GỘI ĐẦU', '#f1ead6', '#c2281f', '#1f4f9b', '#1f4f9b');
  board('comtam', 'CƠM TẤM', 'SƯỜN • BÌ • CHẢ', '#d94f1e', '#fff3c4', '#ffe26a'); board('thuoc', 'NHÀ THUỐC', 'TẬN TÂM • 24/7', '#eef6ee', '#157a4a', '#c2281f', '#157a4a');
  board('vai', 'MAY ĐO ÁO DÀI', 'NHẬN MAY LẤY NHANH', '#8c1f4d', '#ffd9e4', '#ffe9b8', '#e7a93f'); board('che', 'CHÈ BA MÀU', 'SINH TỐ • NƯỚC MÍA', '#f7d7dd', '#b51d5c', '#14724f'); board('bun', 'BÚN CHẢ', 'NEM CUA BỂ', '#20452f', '#ffe26a', '#ffffff', '#e0b04a');
  board('dientu', 'ĐIỆN NƯỚC', 'SỬA CHỮA TẠI NHÀ', '#16324f', '#ffffff', '#8fe3ff'); board('sach', 'NHÀ SÁCH', 'VĂN PHÒNG PHẨM', '#fff4d6', '#1a5a7d', '#c2281f', '#1a5a7d'); board('hoa', 'HOA TƯƠI', 'CÔ LAN', '#f7f2e4', '#c43b6b', '#2f7d4a');
  board('khuvh', 'THÔN LẦM', 'LÀNG VĂN HÓA', '#c9251c', '#ffe26a', '#ffe26a', '#ffe26a'); board('giai', 'PICKLEBALL THÔN LẦM', 'VÀO CỬA TỰ DO', '#0f6f69', '#fff3cf', '#ffd45c', '#ffd45c');
  board('cong', 'THÔN LẦM', 'LÀNG VĂN HÓA', '#b8302a', '#ffe26a', '#fff3cf', '#ffd45c');
  cell('bang', 1560, 224, (w, h) => { g.fillStyle = '#c9251c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffd45c'; g.lineWidth = 7; g.strokeRect(10, 10, w - 20, h - 20); g.textAlign = 'center'; g.textBaseline = 'middle'; fit(BANNER, w - 120, 126, fonts.big); g.fillStyle = 'rgba(70,5,5,.55)'; g.fillText(BANNER, w / 2 + 5, h / 2 + 27); g.fillStyle = '#ffe26a'; g.fillText(BANNER, w / 2, h / 2 + 21); wear(w, h, 0.4); });
  const card = (name, text, bg, fg) => cell(name, 288, 148, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 7; g.strokeRect(9, 9, w - 18, h - 18); g.textAlign = 'center'; g.textBaseline = 'middle'; fit(text, w - 46, 92, fonts.big); g.fillStyle = fg; g.fillText(text, w / 2, h / 2 + 5); });
  card('chao', 'XIN CHÀO', '#fff6dc', '#c9251c'); card('colen', 'CỐ LÊN!', '#ffe26a', '#14724f'); card('thon', 'THÔN LẦM', '#fff6dc', '#0f6f69'); card('nam', '2026', '#ffe26a', '#c9251c');
  const upright = (name, text, bg, fg) => cell(name, 118, 430, (w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(7, 7, w - 14, h - 14); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; const parts = [...text.split(' ')]; const s = (h - 40) / parts.length; parts.forEach((t, i) => { fit(t, w - 26, Math.min(74, s * 0.85), fonts.big); g.fillText(t, w / 2, 24 + s * (i + 0.52)); }); wear(w, h); });
  upright('cau1', 'LÀNG VĂN HÓA', '#b8302a', '#ffe26a'); upright('cau2', 'XÓM NHỎ VUI KHỎE', '#b8302a', '#ffe26a'); upright('vpho', 'PHỞ BÒ GÀ BÚN', '#c2281f', '#ffe26a'); upright('vcafe', 'CÀ PHÊ VÕNG', '#1f4f35', '#ffe9b8'); upright('vkara', 'KA RA O KÊ', '#5b1f7d', '#ffd9f4'); upright('vnha', 'NHÀ NGHỈ 24H', '#16324f', '#8fe3ff'); upright('vnail', 'NAIL TÓC SPA', '#f7d7dd', '#b51d5c');
  // shop interiors
  const inside = (name, back, draw) => cell(name, 330, 290, (w, h) => { const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, back[0]); v.addColorStop(1, back[1]); g.fillStyle = v; g.fillRect(0, 0, w, h); draw(w, h); const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(10,8,12,.5)'); e.addColorStop(0.4, 'rgba(10,8,12,.05)'); e.addColorStop(1, 'rgba(10,8,12,.3)'); g.fillStyle = e; g.fillRect(0, 0, w, h); });
  const goods = ['#d9432f', '#f0b83a', '#2f8f6b', '#e8e2cf', '#3a6fb0', '#e88aa8', '#7a4a2a', '#f4f0e0'];
  const shelves = (w, h, rows, top = 30, bottom = h - 70) => { for (let i = 0; i < rows; i++) { const y0 = top + (bottom - top) * i / rows, s = (bottom - top) / rows; for (let q = 8; q < w - 14;) { const b = 8 + r() * 16, k = s * (0.45 + r() * 0.35); g.fillStyle = goods[r() * goods.length | 0]; g.fillRect(q, y0 + s - k - 4, b, k); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(q + 2, y0 + s - k, 2, k * 0.7); q += b + 2; } g.fillStyle = '#5d3a22'; g.fillRect(4, y0 + s - 5, w - 8, 5); } };
  const bulb = (px, py) => { const v = g.createRadialGradient(px, py, 2, px, py, 70); v.addColorStop(0, 'rgba(255,235,170,.95)'); v.addColorStop(0.15, 'rgba(255,205,110,.5)'); v.addColorStop(1, 'rgba(255,180,80,0)'); g.fillStyle = v; g.fillRect(px - 70, py - 70, 140, 140); };
  inside('in0', ['#4b3324', '#7a5433'], (w, h) => { shelves(w, h, 4); g.fillStyle = '#8a5b34'; g.fillRect(0, h - 72, w * 0.62, 72); g.fillStyle = '#a87443'; g.fillRect(0, h - 76, w * 0.62, 9); bulb(w * 0.5, 34); });
  inside('in1', ['#7c8f7a', '#55665a'], (w, h) => { g.fillStyle = '#d8d2bd'; g.fillRect(0, h * 0.62, w, 3); for (let i = 0; i < 3; i++) { const q = 24 + i * 104; g.fillStyle = '#c9ccd0'; g.fillRect(q, h - 92, 84, 9); g.fillRect(q + 8, h - 84, 5, 60); g.fillRect(q + 70, h - 84, 5, 60); g.fillStyle = ['#c2281f', '#1f6fb0', '#c2281f'][i]; g.fillRect(q - 6, h - 52, 24, 34); g.fillRect(q + 62, h - 52, 24, 34); } g.fillStyle = '#c2281f'; g.fillRect(w * 0.62, 46, 74, 100); g.fillStyle = '#ffe26a'; g.fillRect(w * 0.62 + 12, 60, 50, 60); bulb(w * 0.3, 30); bulb(w * 0.75, 30); });
  inside('in2', ['#2b2220', '#5a3a28'], (w, h) => { shelves(w * 0.5, h, 3, 40, h - 90); g.fillStyle = '#d7b98a'; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(w * 0.6 + i * 34, 70, 12, 0, 7); g.fill(); } g.fillStyle = '#7d4c2b'; g.fillRect(0, h - 82, w, 82); g.fillStyle = '#9a6238'; g.fillRect(0, h - 86, w, 10); bulb(w * 0.7, 40); bulb(w * 0.25, 40); });
  inside('in3', ['#8fa3a8', '#5e7076'], (w, h) => { for (let i = 0; i < 7; i++) { g.fillStyle = goods[(i * 3 + 1) % 8]; g.beginPath(); const q = 30 + i * 44; g.moveTo(q - 16, 46); g.lineTo(q + 16, 46); g.lineTo(q + 22, 186); g.lineTo(q - 22, 186); g.fill(); } g.fillStyle = '#6a4329'; g.fillRect(0, 38, w, 6); g.fillStyle = '#c8bda5'; g.fillRect(0, h - 60, w, 60); bulb(w * 0.5, 24); });
  // old windows and doors
  const louvre = (name, frame, slat, dark) => cell(name, 160, 240, (w, h) => { g.fillStyle = frame; g.fillRect(0, 0, w, h); for (const q of [8, w / 2 + 3]) { g.fillStyle = slat; g.fillRect(q, 10, w / 2 - 11, h - 20); for (let i = 16; i < h - 18; i += 9) { g.fillStyle = dark; g.fillRect(q + 6, i, w / 2 - 23, 4); g.fillStyle = 'rgba(255,255,220,.22)'; g.fillRect(q + 6, i + 4, w / 2 - 23, 1.5); } } wear(w, h, 2); });
  louvre('green', '#1d5a49', '#2f7d64', '#15463a'); louvre('blue', '#2a5d7a', '#4687a3', '#1d4459'); louvre('brown', '#54301c', '#7a4a2c', '#3a2012');
  cell('window', 170, 200, (w, h) => { g.fillStyle = '#e9e2cb'; g.fillRect(0, 0, w, h); const v = g.createLinearGradient(0, 0, w, h); v.addColorStop(0, '#8fb9c9'); v.addColorStop(0.45, '#3b5a68'); v.addColorStop(0.5, '#6d98a6'); v.addColorStop(1, '#24363f'); g.fillStyle = v; g.fillRect(12, 12, w - 24, h - 24); g.fillStyle = 'rgba(240,225,190,.55)'; g.fillRect(12, 12, 30, h - 24); g.fillRect(w - 42, 12, 30, h - 24); g.fillStyle = '#e9e2cb'; g.fillRect(w / 2 - 4, 0, 8, h); g.fillRect(0, h * 0.36, w, 7); g.strokeStyle = '#3a4a4a'; g.lineWidth = 2.5; for (let q = 26; q < w - 12; q += 17) { g.beginPath(); g.moveTo(q, 12); g.lineTo(q, h - 12); g.stroke(); } });
  cell('gate', 260, 260, (w, h) => { g.fillStyle = '#2f6f62'; g.fillRect(0, 0, w, h); for (let q = 0; q < w; q += 20) { g.fillStyle = q / 20 % 2 ? '#276055' : '#3a8273'; g.fillRect(q, 0, 18, h); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(q + 18, 0, 2, h); } g.strokeStyle = '#d5c58c'; g.lineWidth = 3; for (let q = 0; q < w; q += 40) { g.beginPath(); g.moveTo(q, 30); g.lineTo(q + 40, h - 90); g.moveTo(q + 40, 30); g.lineTo(q, h - 90); g.stroke(); } wear(w, h, 3); });
  cell('khoan', 300, 90, (w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(190,40,30,.85)'; g.textAlign = 'center'; g.font = `700 34px ${fonts.text}`; g.fillText('KHOAN CẮT BÊ TÔNG', w / 2, 38); g.font = `700 36px ${fonts.text}`; g.fillText('09xx.xxx.xxx', w / 2, 78); });
  const plate = (name, t) => cell(name, 100, 64, (w, h) => { g.fillStyle = '#1b4fa0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 36px ${fonts.text}`; g.fillText(t, w / 2, h / 2 + 2); });
  ['12', '14B', '27', '36', '7/2', '81', '45', '9A'].forEach((t, i) => plate('so' + i, t));
  cell('menu', 190, 250, (w, h) => { g.fillStyle = '#20302a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a4a2c'; g.lineWidth = 14; g.strokeRect(0, 0, w, h); g.fillStyle = '#fff6dc'; g.textAlign = 'center'; g.font = `42px ${fonts.hand}`; g.fillText('Trà đá', w / 2, 58); g.font = `30px ${fonts.hand}`; ['trà đá  3k', 'nhân trần  5k', 'nước mía  10k', 'kẹo lạc  2k'].forEach((t, i) => g.fillText(t, w / 2, 104 + i * 36)); });
  cell('flag', 240, 160, (w, h) => { g.fillStyle = '#da251d'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd400'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 19 : 48; g.lineTo(w / 2 + Math.cos(a) * q, h / 2 + Math.sin(a) * q); } g.fill(); });
  cell('grille', 256, 128, (w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#f2ead2'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6); g.lineWidth = 4; for (let q = 16; q < w; q += 16) { g.beginPath(); g.moveTo(q, 0); g.lineTo(q, h); g.stroke(); } g.lineWidth = 5; for (let q = 32; q < w; q += 64) { g.beginPath(); g.arc(q, h / 2, 20, 0, 7); g.stroke(); g.beginPath(); g.moveTo(q, h / 2 - 34); g.lineTo(q + 26, h / 2); g.lineTo(q, h / 2 + 34); g.lineTo(q - 26, h / 2); g.closePath(); g.stroke(); } });
  return {canvas, at: name => { if (!map[name]) throw Error('no sign ' + name); return map[name]; }};
}

// --- the street ----------------------------------------------------------------------------------------

const ROAD = 6.7, CURB = 0.15, FRONT = 9.9;                               // half widths: road edge, house fronts
export {ROAD, CURB, FRONT};

const PAINT = [0xf0c25a, 0xe9b44c, 0xf3dda6, 0x9fc9a5, 0x7fb9b4, 0xe8a48c, 0xf2e8cf, 0x8fb4d0, 0xdd8f6a, 0xc9d8a8, 0xf5cf7e, 0xe6c7b0].map(hex);
const IRON = hex(0x2c4a46), TRUNK = hex(0x7a5a42), INKY = hex(0x1c1a22), CREAM = hex(0xf6ecd2), RED = hex(0xc9281f), BLUE = hex(0x1f66b0);

export function buildStreet(atlas) {
  const m = new Mesh(), r = rng(20), pick = a => a[r() * a.length | 0], A = MAT;
  const sign = (a, b, c, d, name, extra = 0) => m.quad(a, b, c, d, [255, 255, 255], A.ATLAS, atlas.at(name), extra);

  // sky, far hills and city blocks
  m.ball(0, -30, 0, 420, [255, 255, 255], A.SKY, 40);
  for (const end of [-1, 1]) for (let layer = 0; layer < 3; layer++) {
    const z = end * (150 + layer * 45), col = [hex(0x6f9a86), hex(0x7fa7ad), hex(0x9dbccb)][layer]; let last = null;
    for (let i = -24; i <= 24; i++) { const x = i * 11, h = 9 + layer * 12 + 9 * Math.sin(i * 0.41 + layer * 2 + end) + 5 * Math.sin(i * 1.13 + layer); if (last) { const a = [last[0], -2, z], b = [x, -2, z], c = [x, h, z], d = last; end < 0 ? m.quad(a, b, c, d, col, A.FAR) : m.quad(b, a, d, c, col, A.FAR); } last = [x, h, z]; }
    if (layer === 0) for (let i = 0; i < 26; i += 3) { const x = -120 + i * 9.6 + r() * 5, w = 4 + r() * 5, h = 8 + r() * 9; m.box(x, -1, z * 0.8 - 3, x + w, h, z * 0.8 + 3, mix(pick(PAINT), hex(0x9dbccb), 0.55), A.FAR); }
  }

  // ground: road, gutter, curb, pavement
  const Z = 74;
  for (let z = -Z; z < Z; z += 4) m.quad([-ROAD, 0, z + 4], [ROAD, 0, z + 4], [ROAD, 0, z], [-ROAD, 0, z], hex(0x8b8782), A.GROUND);
  for (const s of [-1, 1]) {
    for (let z = -Z; z < Z; z += 1.2) m.box(s * ROAD, 0, z + 0.02, s * (ROAD + 0.22), CURB, z + 1.18, shade(hex((Math.round(z / 1.2) & 1) ? 0xd9d2c0 : 0xc4584a), 0.9 + r() * 0.15), A.WALL, 1);
    m.quad([Math.min(s * (ROAD + 0.22), s * 14), CURB, Z], [Math.max(s * (ROAD + 0.22), s * 14), CURB, Z], [Math.max(s * (ROAD + 0.22), s * 14), CURB, -Z], [Math.min(s * (ROAD + 0.22), s * 14), CURB, -Z], hex(0xc9a58c), A.PAVE);
  }
  // the street ends in a cross road with trees and walls
  for (const e of [-1, 1]) { const z = e * Z; m.quad([-80, -0.02, z + (e > 0 ? 60 : 0)], [80, -0.02, z + (e > 0 ? 60 : 0)], [80, -0.02, z - (e > 0 ? 0 : 60)], [-80, -0.02, z - (e > 0 ? 0 : 60)], hex(0x8c9a6c), A.PLAIN); m.box(-40, 0, z + e * 9, 40, 1.1, z + e * 9.4, hex(0xd9b87c), A.WALL, 2); }

  const shops = {'-1': ['cafe', 'taphoa', 'pho', 'hottoc', 'vai', 'sach', 'comtam', 'dientu', 'hoa', 'thuoc'], '1': ['banhmi', 'bun', 'suaxe', 'che', 'thuoc', 'taphoa', 'cafe', 'hoa', 'pho', 'sach']};
  const extra = village(m, atlas, {leaf, plant, wire, ROAD, CURB}), garden = (z, k) => Math.abs(z) > 19 ? k % 2 === 1 : k % 3 === 1;
  const near = {'-1': -7.6, '1': -7.6};
  for (const s of [-1, 1]) {
    let z = near[s], k = 0;
    while (z < 62) { const w = 3.9 + r() * 1.3; garden(z, k) ? extra.garden(s, z, z + w, k >> 1) : house(s, z, z + w, k, shops[s][k % 10], k); z += w + 0.02; k++; }
    z = near[s];
    while (z > -64) { const w = 3.9 + r() * 1.3; garden(z, k) ? extra.garden(s, z - w, z, k >> 1) : house(s, z - w, z, k, shops[s][k % 10], k); z -= w + 0.02; k++; }
  }

  function house(s, z0, z1, k, shop, id) {
    // local frame: along = position on the facade, out = towards the road
    const X = out => s * (FRONT - out), w = z1 - z0, mid = (z0 + z1) / 2, near = Math.abs(mid) < 24, wall = pick(PAINT), trim = r() < 0.5 ? CREAM : shade(wall, 1.16), dark = shade(wall, 0.72);
    const low = s < 0 && Math.abs(mid + 2) < 13 || Math.abs(mid) > 19;                            // keep the sunny side low so the court gets light
    const floors = low ? (r() < 0.45 ? 1 : 2) : 2 + (r() * 2.6 | 0), G = 3.5, F = 3.05, top = G + (floors - 1) * F, back = 9;
    // a panel on the facade, facing the road
    const face = (a0, a1, y0, y1, out, col, mat, uv, extra) => s < 0 ? m.quad([X(out), y0, a1], [X(out), y0, a0], [X(out), y1, a0], [X(out), y1, a1], col, mat, uv, extra) : m.quad([X(out), y0, a0], [X(out), y0, a1], [X(out), y1, a1], [X(out), y1, a0], col, mat, uv, extra);
    const slab = (a0, a1, y0, y1, in_, out, col, mat = A.WALL, extra = 0) => m.box(X(in_), y0, a0, X(out), y1, a1, col, mat, extra);
    // shell
    m.box(X(0), 0, z0, X(-back), top, z1, wall, A.WALL, 3 + (r() * 3 | 0), s < 0 ? 'ew' : 'ew');
    // facade with a shop opening on the ground floor
    const o0 = z0 + 0.35, o1 = z1 - 0.35, oy = 2.75; face(z0, z1, oy, top, 0, wall, A.WALL, [0, oy, w, top], 3); face(z0, o0, 0, oy, 0, wall, A.WALL, [0, 0, 0.35, oy], 3); face(o1, z1, 0, oy, 0, wall, A.WALL, [0, 0, 0.35, oy], 3);
    const kind = r();
    if (kind < 0.72) { face(o0, o1, CURB, oy, -0.7, [255, 255, 255], A.ATLAS, atlas.at('in' + (id * 7 % 4)), 1); slab(o0, o0 + 0.05, CURB, oy, -0.7, 0, dark); slab(o1 - 0.05, o1, CURB, oy, -0.7, 0, dark); const roll = 0.25 + r() * 0.5; face(o0, o1, oy - roll, oy, -0.06, hex(0x9aa39f), A.SHUTTER, [0, 0, w, roll]); }
    else if (kind < 0.86) face(o0, o1, CURB, oy, -0.08, pick([hex(0x8fa29e), hex(0x5f8f86), hex(0xa9adb0)]), A.SHUTTER, [0, 0, w, oy]);
    else face(o0, o1, CURB, oy, -0.06, [255, 255, 255], A.ATLAS, atlas.at('gate'));
    if (kind < 0.86) {                                                       // sign board and awning
      const sy = 2.85, sh = Math.min(0.98, w * 0.24), b0 = z0 + 0.12, b1 = z1 - 0.12; slab(b0, b1, sy, sy + sh, 0, 0.16, shade(dark, 0.8)); face(b0 + 0.03, b1 - 0.03, sy + 0.03, sy + sh - 0.03, 0.17, [255, 255, 255], A.ATLAS, atlas.at(shop), 0);
      const aw = r(), y1 = 2.82, d = 1.15 + r() * 0.5, y0 = y1 - 0.42, col = pick([hex(0xd8432f), hex(0x1f7f6d), hex(0x2a63a8), hex(0xe0902c)]), mat = aw < 0.6 ? A.AWNING : A.TIN, c = aw < 0.6 ? col : hex(0x8f9d9b);
      const p = (a, y, out) => [X(out), y, a]; const L = [p(b0, y0, d), p(b1, y0, d), p(b1, y1, 0.1), p(b0, y1, 0.1)]; if (s < 0) m.quad(L[1], L[0], L[3], L[2], c, mat, [0, 0, w, 1]); else m.quad(...L, c, mat, [0, 0, w, 1]);
      if (s < 0) m.quad(L[0], L[1], L[2], L[3], shade(c, 0.6), mat, [0, 0, w, 1]); else m.quad(L[1], L[0], L[3], L[2], shade(c, 0.6), mat, [0, 0, w, 1]);
      face(b0, b1, y0 - 0.2, y0, d, c, mat, [0, 0, w, 0.2]); for (const a of [b0 + 0.05, b1 - 0.05]) m.tube([p(a, y0, d - 0.03), p(a, y0 - 0.1, 0.05)], 0.02, IRON, A.METAL, 4);
    }
    if (r() < 0.55) { const y = G + 0.55, u = z0 + (r() < 0.5 ? 0.25 : w - 0.4), v = pick(['vpho', 'vcafe', 'vkara', 'vnha', 'vnail']); if (floors > 1) { const x0 = X(0.12), x1 = X(0.78), q = [[x0, y, u], [x1, y, u], [x1, y + 2.35, u], [x0, y + 2.35, u]]; const uv = atlas.at(v); if (s < 0) { m.quad(q[0], q[1], q[2], q[3], [255, 255, 255], A.ATLAS, uv, 1); m.quad([x1, y, u - 0.1], [x0, y, u - 0.1], [x0, y + 2.35, u - 0.1], [x1, y + 2.35, u - 0.1], [255, 255, 255], A.ATLAS, uv, 1); } else { m.quad(q[1], q[0], q[3], q[2], [255, 255, 255], A.ATLAS, uv, 1); m.quad([x0, y, u - 0.1], [x1, y, u - 0.1], [x1, y + 2.35, u - 0.1], [x0, y + 2.35, u - 0.1], [255, 255, 255], A.ATLAS, uv, 1); } } }
    // upper floors
    for (let f = 1; f < floors; f++) {
      const y = G + (f - 1) * F, style = (r() * 3) | 0, bal = r() < 0.78, reach = 0.75 + r() * 0.4;
      slab(z0, z1, y - 0.09, y + 0.09, 0, 0.12, trim);
      if (bal) {
        slab(z0 + 0.06, z1 - 0.06, y - 0.05, y + 0.1, 0, reach, trim); const rail = r();
        if (rail < 0.62) { face(z0 + 0.08, z1 - 0.08, y + 0.1, y + 1.02, reach - 0.04, rail < 0.3 ? IRON : CREAM, A.ATLAS, atlas.at('grille'), 2); slab(z0 + 0.06, z1 - 0.06, y + 1, y + 1.06, reach - 0.08, reach, rail < 0.3 ? IRON : trim); for (const a of [z0 + 0.07, z1 - 0.12]) slab(a, a + 0.05, y + 0.1, y + 1.02, 0, reach - 0.03, rail < 0.3 ? IRON : trim, A.WALL); }
        else { slab(z0 + 0.06, z1 - 0.06, y + 0.1, y + 0.92, reach - 0.12, reach, rail < 0.82 ? wall : trim, A.WALL, 3); slab(z0 + 0.02, z1 - 0.02, y + 0.9, y + 1, reach - 0.18, reach + 0.05, trim); }
        const pots = 1 + r() * 4 | 0; for (let i = 0; i < pots; i++) { const a = z0 + 0.4 + r() * (w - 0.8); plant(X(reach - 0.25), y + 0.1, a, 0.35 + r() * 0.4, r() < 0.4); }
        if (r() < 0.35 && near) laundry(s, X(reach - 0.3), y + 2.15, z0 + 0.4, z1 - 0.4);
        if (r() < 0.35) flagpole(s, X(reach), y + 0.9, z0 + 0.5);
      } else if (r() < 0.7) { const a = mid - 0.45 + r() * 0.5; slab(a, a + 0.85, y + 0.32, y + 0.9, 0.05, 0.38, hex(0xe6e4da), A.WALL, 1); face(a + 0.06, a + 0.56, y + 0.37, y + 0.85, 0.385, hex(0x5a6468), A.SHUTTER, [0, 0, 0.5, 0.5]); }
      const doors = style === 0 ? 1 : 2, dw = style === 0 ? Math.min(1.5, w * 0.36) : Math.min(1.05, w * 0.25), louvres = r() < 0.55 ? pick(['green', 'blue', 'brown']) : 'window';
      for (let i = 0; i < doors; i++) { const c = z0 + w * (doors === 1 ? 0.5 : i ? 0.73 : 0.27), y0 = bal ? y + 0.12 : y + 0.95, y1 = y + 2.42; slab(c - dw / 2 - 0.09, c + dw / 2 + 0.09, y0 - (bal ? 0 : 0.1), y1 + 0.12, 0, 0.05, trim); face(c - dw / 2, c + dw / 2, y0, y1, 0.06, [255, 255, 255], A.ATLAS, atlas.at(louvres), louvres === 'window' ? 1 : 0); slab(c - dw / 2 - 0.16, c + dw / 2 + 0.16, y1 + 0.12, y1 + 0.2, 0, 0.3, trim); }
    }
    // roof
    slab(z0 - 0.02, z1 + 0.02, top - 0.12, top + 0.16, -0.1, 0.22, trim);
    const roof = r();
    if (low || roof < 0.36) { const h = 1.25 + r() * 0.4, e = 0.5, ridge = X(-back / 2), q = [[X(e), top + 0.06, z0], [X(e), top + 0.06, z1], [ridge, top + h + 0.5, z1], [ridge, top + h + 0.5, z0]], col = shade(hex(0xc65a35), 0.85 + r() * 0.3); if (s < 0) m.quad(q[1], q[0], q[3], q[2], col, A.TILE, [0, 0, w, 5]); else m.quad(q[0], q[1], q[2], q[3], col, A.TILE, [0, 0, w, 5]); for (const a of [z0, z1]) { const i = m.vertex(X(0), top, a, 0, 0, a === z0 ? -1 : 1, wall, A.WALL); m.vertex(ridge, top + h + 0.45, a, 0, 0, a === z0 ? -1 : 1, wall, A.WALL); m.vertex(ridge, top, a, 0, 0, a === z0 ? -1 : 1, wall, A.WALL); m.tri(i, i + 1, i + 2); } }
    else {
      slab(z0, z1, top + 0.1, top + 0.75, -0.12, 0.02, trim, A.WALL, 3); m.quad([X(0), top + 0.1, z1], [X(-back), top + 0.1, z1], [X(-back), top + 0.1, z0], [X(0), top + 0.1, z0], hex(0xa9a79d), A.WALL);
      if (r() < 0.65) { const a = z0 + 0.9 + r() * (w - 1.8), x = X(-1.9), b = top + 0.1; for (const [i, j] of [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]]) m.box(x + i - 0.04, b, a + j - 0.04, x + i + 0.04, b + 1.1, a + j + 0.04, hex(0x6b6f70), A.METAL); m.lathe(x, b + 1.1, a, [[0.02, 0], [0.62, 0.02], [0.66, 0.2], [0.62, 0.35], [0.66, 0.5], [0.62, 0.65], [0.66, 0.85], [0.6, 1.1], [0.2, 1.3], [0.12, 1.42], [0, 1.42]], r() < 0.75 ? hex(0xcfd8da) : hex(0x2f6fb0), A.METAL, 14); }
      if (r() < 0.6) { const a0 = z0 + 0.2, a1 = z1 - 0.2, b = top + 2.5; m.box(X(-2.8), top, a0, X(-7), b, a1, shade(wall, 1.05), A.WALL, 3); const q = [[X(-2), b, a0 - 0.15], [X(-2), b, a1 + 0.15], [X(-7.2), b + 0.5, a1 + 0.15], [X(-7.2), b + 0.5, a0 - 0.15]]; if (s < 0) m.quad(q[1], q[0], q[3], q[2], hex(0x7fa7a0), A.TIN, [0, 0, w, 3]); else m.quad(...q, hex(0x7fa7a0), A.TIN, [0, 0, w, 3]); }
      for (let i = 0; i < 3; i++) if (r() < 0.6) plant(X(-0.45), top + 0.15, z0 + 0.4 + r() * (w - 0.8), 0.6 + r() * 0.6, r() < 0.5);
      if (r() < 0.4) { const a = z0 + r() * w, x = X(-1); m.tube([[x, top, a], [x, top + 2.6, a]], 0.025, INKY, A.METAL, 4); for (let i = 0; i < 5; i++) m.tube([[x - 0.5 + i * 0.06, top + 2.5 - i * 0.12, a - 0.4], [x - 0.5 + i * 0.06, top + 2.5 - i * 0.12, a + 0.4]], 0.012, INKY, A.METAL, 3); }
    }
    // details at street level
    face(z0 + 0.03, z0 + 0.31, 2.02, 2.2, 0.02, [255, 255, 255], A.ATLAS, atlas.at('so' + id % 8)); if (r() < 0.4 && near) face(z1 - 0.34 - 0.0, z1 - 0.02, 0.9, 1.0, 0.012, [255, 255, 255], A.ATLAS, atlas.at('khoan'), 2);
    m.tube([[X(0.07), CURB, z0 + 0.06], [X(0.07), top, z0 + 0.06]], 0.045, hex(0xcfc8b4), A.WALL, 5);
    if (near && kind < 0.72 && r() < 0.75) front(s, X, z0, z1, shop);
    if (r() < 0.5) lantern(X(0.9), 2.3, z0 + 0.5 + r() * 0.6, pick([RED, hex(0xe89a2c), RED]));
  }

  function plant(x, y, z, h, flowers) {
    m.lathe(x, y, z, [[0.02, 0], [0.1 + h * 0.08, 0], [0.14 + h * 0.1, 0.22], [0.12 + h * 0.1, 0.22], [0, 0.18]], pick([hex(0xb8613a), hex(0x9a4f32), hex(0xd8d2c2), hex(0x35708c)]), A.WALL, 8);
    const c = pick([hex(0x4f8a3c), hex(0x6ba04a), hex(0x3f7d4b)]), num = 5 + h * 9 | 0;
    for (let i = 0; i < num; i++) { const a = r() * 6.3, q = r() * h * 0.42; leaf(x + Math.cos(a) * q, y + 0.24 + r() * h * 0.85, z + Math.sin(a) * q, 0.18 + h * 0.2, c, [Math.cos(a) * 0.6, 0.7, Math.sin(a) * 0.6]); }
    if (flowers) for (let i = 0; i < 5; i++) leaf(x + (r() - 0.5) * h * 0.7, y + 0.3 + r() * h * 0.8, z + (r() - 0.5) * h * 0.7, 0.13, pick([hex(0xe4406a), hex(0xf08030), hex(0xf6d24a)]), [0, 1, 0]);
  }
  function leaf(x, y, z, size, col, n) {
    const a = r() * 6.3, t = r() * 1.6 - 0.8, u = [Math.cos(a), t * 0.6, Math.sin(a)], b = r() * 6.3, v = [Math.sin(b) * 0.5 - Math.sin(a) * 0.5, 0.9, Math.cos(a) * 0.5]; const k = size * 0.5, p = (i, j) => [x + (u[0] * i + v[0] * j) * k, y + (u[1] * i + v[1] * j) * k, z + (u[2] * i + v[2] * j) * k], l = Math.hypot(...n) || 1;
    m.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), shade(col, 0.82 + r() * 0.34), A.LEAF, [0, 0, 1, 1], r() * 255, n.map(q => q / l));
  }
  function laundry(s, x, y, z0, z1) { m.tube([[x, y, z0], [x, y - 0.05, (z0 + z1) / 2], [x, y, z1]], 0.01, INKY, A.PLAIN, 3); for (let z = z0 + 0.2; z < z1 - 0.4; z += 0.45 + r() * 0.2) { const c = pick([hex(0xe9e4d6), hex(0xd8574a), hex(0x4b86b5), hex(0xe8b84e), hex(0x7fb59c)]), h = 0.45 + r() * 0.35, w = 0.36; m.quad([x, y - h, z], [x, y - h, z + w], [x, y - 0.03, z + w], [x, y - 0.03, z], c, A.FLAG, [0, 0, 0.3, 0.3], 1); } }
  function flagpole(s, x, y, z) { const e = [x - s * 1.1, y + 1.25, z]; m.tube([[x, y, z], e], 0.022, hex(0xd9c9a0), A.WALL, 5); const t = k => [x - s * 1.1 * k, y + 1.25 * k, z], a = t(1), b = t(0.42), w = 0.98, uv = atlas.at('flag'); m.quad([b[0], b[1] - 0.15, z], [b[0] - s * 0.05, b[1] - 0.2, z + w], [a[0] - s * 0.05, a[1] - 0.12, z + w], a, [255, 255, 255], A.ATLAS, uv, 3); }
  function lantern(x, y, z, col) { m.tube([[x, y + 0.2, z], [x, y + 0.6, z]], 0.008, INKY, A.PLAIN, 3); m.lathe(x, y - 0.2, z, [[0.05, 0], [0.16, 0.06], [0.21, 0.2], [0.16, 0.34], [0.05, 0.4]], col, A.LAMP, 10); m.lathe(x, y - 0.42, z, [[0.004, 0], [0.018, 0.2], [0.03, 0.22]], hex(0xe8b23c), A.PLAIN, 5); }

  function stool(x, z, col, y = CURB) { m.box(x - 0.14, y + 0.25, z - 0.14, x + 0.14, y + 0.28, z + 0.14, col, A.WALL); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.tube([[x + i * 0.12, y + 0.26, z + j * 0.12], [x + i * 0.15, y, z + j * 0.15]], 0.022, shade(col, 0.88), A.WALL, 4); }
  function table(x, z, col, y = CURB) { m.box(x - 0.29, y + 0.44, z - 0.29, x + 0.29, y + 0.48, z + 0.29, col, A.WALL); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.tube([[x + i * 0.25, y + 0.45, z + j * 0.25], [x + i * 0.27, y, z + j * 0.27]], 0.025, shade(col, 0.88), A.WALL, 4); for (let i = 0; i < 3; i++) { const a = x - 0.18 + r() * 0.36, b = z - 0.18 + r() * 0.36; m.lathe(a, y + 0.48, b, [[0.03, 0], [0.04, 0.11], [0.034, 0.11], [0.025, 0.02]], pick([hex(0xc98a3c), hex(0xe9e4d0), hex(0x7a4a24)]), A.WALL, 7); } }
  function front(s, X, z0, z1, shop) { const x = X(1.7), c = pick([RED, BLUE, hex(0x1f8f6d)]); if (['cafe', 'pho', 'comtam', 'bun', 'che', 'banhmi'].includes(shop)) for (let z = z0 + 0.8; z < z1 - 0.6; z += 1.7) { table(x, z, c); stool(x - s * 0.52, z + 0.05, c); stool(x + s * 0.5, z - 0.1, c); stool(x, z + 0.55, c); } else { m.box(X(0.35), CURB, z0 + 0.5, X(1), CURB + 0.7, z1 - 0.7, hex(0x8a5b34), A.WALL, 1); for (let i = 0; i < 9; i++) { const z = z0 + 0.65 + i * (z1 - z0 - 1.5) / 9; m.box(X(0.42), CURB + 0.7, z, X(0.9), CURB + 0.85 + r() * 0.2, z + 0.22, pick([hex(0xe0902c), hex(0xd8432f), hex(0x7fb04a), hex(0xf2e2b0), hex(0x3a6fb0)]), A.WALL); } } }

  // scooters along the curb
  function scooter(x, z, a, col) {
    const c = Math.cos(a), s = Math.sin(a), p = (f, y, w) => [x + f * c - w * s, y, z + f * s + w * c], y0 = 0, tyre = hex(0x26262b), t = (pts, rr, cc, mat = A.WALL, sd = 7) => m.tube(pts.map(q => p(...q)), rr, cc, mat, sd);
    for (const f of [-0.6, 0.62]) { const ring = []; for (let i = 0; i <= 14; i++) { const w = i / 14 * Math.PI * 2; ring.push([f + Math.cos(w) * 0.23, y0 + 0.27 + Math.sin(w) * 0.23, 0]); } t(ring, 0.05, tyre, A.WALL, 6); t([[f, 0.27, -0.05], [f, 0.27, 0.05]], 0.09, hex(0xb9c0c2), A.METAL, 8); }
    const hull = (pts, w0, w1, cc) => { for (let i = 0; i < pts.length - 1; i++) { const [a0, b0, d0] = pts[i], [a1, b1, d1] = pts[i + 1]; for (const e of [-1, 1]) { const q = [p(a0, b0, e * w0), p(a1, b1, e * w1), p(a1, d1, e * w1), p(a0, d0, e * w0)]; e > 0 ? m.quad(...q, cc, A.WALL) : m.quad(q[1], q[0], q[3], q[2], cc, A.WALL); } m.quad(p(a0, d0, w0), p(a1, d1, w1), p(a1, d1, -w1), p(a0, d0, -w0), cc, A.WALL); } };
    hull([[-0.78, 0.5, 0.72], [-0.45, 0.32, 0.78], [-0.08, 0.3, 0.7], [0, 0.26, 0.36]], 0.12, 0.15, col); hull([[0, 0.24, 0.33], [0.34, 0.24, 0.33]], 0.15, 0.13, shade(col, 0.8)); hull([[0.3, 0.26, 0.95], [0.42, 0.3, 1.0]], 0.17, 0.14, col); hull([[0.42, 0.42, 0.62], [0.72, 0.5, 0.56]], 0.07, 0.06, col);
    hull([[-0.74, 0.74, 0.82], [-0.35, 0.76, 0.83], [0.02, 0.7, 0.77]], 0.12, 0.11, hex(0x2a2226)); t([[0.62, 0.27, 0.07], [0.42, 0.9, 0.05]], 0.022, hex(0xaab2b4), A.METAL, 5); t([[0.38, 1.03, -0.31], [0.4, 1.0, 0], [0.38, 1.03, 0.31]], 0.02, INKY, A.METAL, 5); t([[0.44, 0.98, 0], [0.52, 0.94, 0]], [0.09, 0.07], hex(0xf2ead0), A.METAL, 8);
    for (const e of [-1, 1]) { t([[0.38, 1.03, e * 0.25], [0.36, 1.2, e * 0.3]], 0.008, INKY, A.METAL, 3); m.ball(...p(0.36, 1.22, e * 0.31), 0.05, INKY, A.METAL, 6, 0.7); } t([[-0.75, 0.3, 0.14], [-0.25, 0.27, 0.14]], 0.045, hex(0x8a8f92), A.METAL, 6); t([[-0.1, 0.25, -0.1], [-0.15, 0.02, -0.2]], 0.015, INKY, A.METAL, 3);
  }
  const bikes = [0xc9281f, 0x2a63a8, 0x1f7f6d, 0xe9e2cc, 0x26262b, 0xe0902c].map(hex);
  for (const s of [-1, 1]) for (let z = -52; z < 52; z += 0.78) { const zone = Math.sin(z * 0.23 + s) + Math.sin(z * 0.61 + s * 2); if (zone > 0.75 && !(Math.abs(z) < 15) && r() < 0.9) scooter(s * 7.75, z, s < 0 ? 0.25 + r() * 0.12 : Math.PI - 0.25 - r() * 0.12, pick(bikes)); }

  // trees on the pavement; a flame tree in bloom near the court
  function tree(x, z, h, spreadR, leafs, blossoms = 0, seed = 1) {
    const q = rng(seed), pts = [], rad = []; let px = x, pz = z; const lean = [(q() - 0.5) * 0.7, (q() - 0.5) * 0.7];
    for (let i = 0; i <= 6; i++) { const k = i / 6; pts.push([px + lean[0] * k * k + Math.sin(k * 5 + seed) * 0.06, CURB + h * 0.62 * k, pz + lean[1] * k * k]); rad.push(0.21 * (1 - 0.55 * k) + (i === 0 ? 0.1 : 0)); }
    m.tube(pts, rad, TRUNK, A.BARK, 9); m.lathe(x, CURB, z, [[0.62, 0], [0.62, 0.1], [0.5, 0.1], [0.5, 0.02]], hex(0xb9b1a0), A.WALL, 8); m.lathe(x, CURB + 0.02, z, [[0.24, 0], [0.225, 0.8]], hex(0xeeeadc), A.WALL, 9);     // whitewashed foot
    const crown = pts[6], tips = [];
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + q(), u = spreadR * (0.45 + q() * 0.5), e = [crown[0] + Math.cos(a) * u, crown[1] + h * (0.1 + q() * 0.24), crown[2] + Math.sin(a) * u], c = [crown[0] + Math.cos(a) * u * 0.45, crown[1] + h * 0.07, crown[2] + Math.sin(a) * u * 0.45]; m.tube([pts[4 + (i & 1)], c, e], [0.1, 0.07, 0.03], TRUNK, A.BARK, 5); tips.push(e); }
    tips.push([crown[0], crown[1] + h * 0.3, crown[2]], [crown[0] + 0.5, crown[1] + h * 0.18, crown[2] - 0.4]);
    for (const t of tips) { const R = spreadR * (0.34 + q() * 0.14); m.ball(t[0], t[1], t[2], R * 0.62, shade(leafs, 0.62), A.CLUMP, 10, 0.66); for (let i = 0; i < 62; i++) { const u = q() * 2 - 1, a = q() * 6.283, w = Math.sqrt(1 - u * u), n = [w * Math.cos(a), u, w * Math.sin(a)], k = R * (0.62 + q() * 0.5); leaf(t[0] + n[0] * k, t[1] + n[1] * k * 0.68, t[2] + n[2] * k, 0.62 + q() * 0.4, u > 0 && q() < blossoms ? mix(hex(0xe8401f), hex(0xf08a2c), q()) : leafs, [n[0], n[1] + 0.35, n[2]]); } }
  }
  const GREEN = [0x6f9a3e, 0x5b8c42, 0x86a845, 0x4f8549].map(hex);
  tree(-8.1, -10.8, 7.4, 3, GREEN[0], 0.5, 3); tree(8.1, -13.2, 7.8, 3, GREEN[1], 0, 4); tree(-8.1, 11.6, 7.2, 2.8, GREEN[2], 0, 5); tree(8.1, 12.8, 7.2, 2.9, GREEN[0], 0.45, 6);
  [[-1, -24], [1, -28], [-1, -37], [1, -43], [-1, -51], [1, -57], [-1, 26], [1, 29], [-1, 40], [1, 44], [-1, 54], [1, 58]].forEach(([s, z], i) => tree(s * 8.1, z, 6.6 + r() * 1.8, 2.6 + r() * 0.6, pick(GREEN), i % 4 === 1 ? 0.45 : 0, 10 + i));
  for (const e of [-1, 1]) for (let i = 0; i < 9; i++) tree(-24 + i * 6 + r() * 2, e * (78 + r() * 5), 8 + r() * 3, 3.4, pick(GREEN), 0, 40 + i + e);

  // power poles with the usual tangle
  const poles = []; for (let z = -61.5; z < 70; z += 17.6) poles.push(z);
  function wire(a, b, sag, rad, col = INKY) { const p = []; for (let i = 0; i <= 8; i++) { const k = i / 8; p.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - sag * 4 * k * (1 - k), a[2] + (b[2] - a[2]) * k]); } m.tube(p, rad, col, A.PLAIN, 3); }
  for (const s of [-1, 1]) { const x = s * 7.15; poles.forEach((z0, i) => { const z = z0 + (s > 0 ? 6 : 0);
    m.lathe(x, CURB, z, [[0.17, 0], [0.105, 8.6], [0, 8.6]], hex(0xb5afa3), A.WALL, 8, 1, 1, 1); for (const y of [8.1, 7.3]) m.box(x - 0.85, y, z - 0.05, x + 0.85, y + 0.1, z + 0.05, hex(0x6f6a62), A.METAL); for (const [q, y] of [[-0.8, 8.2], [-0.4, 8.2], [0.4, 8.2], [0.8, 8.2]]) m.lathe(x + q, y, z, [[0.03, 0], [0.05, 0.05], [0.03, 0.1], [0.05, 0.14], [0, 0.18]], hex(0xe8dcc8), A.WALL, 6);
    if (i % 3 === 1) { m.lathe(x + s * 0.42, 5.8, z, [[0.02, 0], [0.3, 0.02], [0.32, 0.8], [0.02, 0.9]], hex(0x8c9693), A.METAL, 10); } m.box(x - 0.2, 4.4, z - 0.28, x + 0.12, 5.1, z - 0.1, hex(0x7d8a86), A.METAL); m.box(x - 0.16, 3.4, z + 0.1, x + 0.16, 3.85, z + 0.24, hex(0xcfd2c8), A.METAL);
    for (let k = 0; k < 3; k++) { const ring = []; for (let j = 0; j <= 12; j++) { const w = j / 12 * 6.283; ring.push([x - s * 0.12 + Math.cos(w) * (0.26 + k * 0.05), 5.5 + k * 0.12 + Math.sin(w) * (0.24 + k * 0.04), z + (k - 1) * 0.07]); } m.tube(ring, 0.018, INKY, A.PLAIN, 3); }
    const lamp = [x - s * 1.5, 6.6, z]; m.tube([[x, 6.2, z], [x - s * 0.7, 6.65, z], lamp], 0.035, hex(0x6f7a78), A.METAL, 5); m.lathe(lamp[0], lamp[1] - 0.14, z, [[0.02, 0], [0.16, 0.02], [0.2, 0.12], [0.06, 0.2]], hex(0xffe6a8), A.LAMP, 8);
    if (i + 1 < poles.length) { const e = z + 17.6; for (const q of [-0.8, -0.4, 0.4, 0.8]) wire([x + q, 8.36, z], [x + q, 8.36, e], 0.42 + r() * 0.2, 0.012); for (let k = 0; k < 9; k++) wire([x - s * 0.1 + (r() - 0.5) * 0.2, 5.3 + r() * 0.8, z], [x - s * 0.1 + (r() - 0.5) * 0.2, 5.3 + r() * 0.8, e], 0.35 + r() * 0.75, 0.014 + r() * 0.016); }
    for (let k = 0; k < 3; k++) wire([x, 5.4 + r() * 0.6, z], [s * FRONT, 3.9 + r() * 3, z + (r() - 0.5) * 9], 0.25, 0.012); }); }
  for (const z of [-17.5, -34, 21, 38]) wire([-7.15, 6.1, z], [7.15, 6.3, z + 3], 0.55, 0.018);

  // pennants over the court, banners at both ends
  const penn = [0xd8432f, 0xf2b233, 0x1f8f7d, 0xf5ecd4, 0x2a63a8].map(hex);
  for (const [z, h] of [[-11.2, 5.7], [-15, 6], [10.4, 5.9], [15, 6.1]]) { const a = [-7.1, h, z], b = [7.1, h, z + 1]; wire(a, b, 0.7, 0.01, hex(0x5a4a3a)); for (let i = 1; i < 26; i++) { const k = i / 26, x = a[0] + (b[0] - a[0]) * k, y = h - 0.7 * 4 * k * (1 - k), zz = z + k, c = penn[i % 5], n = m.vertex(x - 0.17, y, zz, 0, 0, 1, c, A.FLAG, 0, 0, 2); m.vertex(x + 0.17, y, zz, 0, 0, 1, c, A.FLAG, 0, 0, 2); m.vertex(x, y - 0.44, zz, 0, 0, 1, c, A.FLAG, 0.5, 1, 2); m.tri(n, n + 2, n + 1); if (i % 2) m.ball(x + 0.14, y - 0.07, zz, 0.055, hex(0xffe0a0), A.LAMP, 6); } }
  for (const e of [-1, 1]) for (let i = -2; i <= 2; i++) { const x = i * 2.42, z = e * 12.3, bar = hex(0xe9e4d6); m.box(x - 1.12, 0.12, z - 0.03, x + 1.12, 0.98, z + 0.03, i & 1 ? hex(0x0f6f69) : hex(0xb8342a), A.WALL, 1); for (const q of [-1.14, 1.14]) { m.box(x + q - 0.03, 0, z - 0.05, x + q + 0.03, 1.06, z + 0.05, bar, A.METAL); m.box(x + q - 0.04, 0, z - 0.3, x + q + 0.04, 0.05, z + 0.3, bar, A.METAL); }
    const uv = atlas.at(i & 1 ? 'khuvh' : 'giai'); m.quad([x - 1.08, 0.3, z + 0.035], [x + 1.08, 0.3, z + 0.035], [x + 1.08, 0.82, z + 0.035], [x - 1.08, 0.82, z + 0.035], [255, 255, 255], A.ATLAS, uv); m.quad([x + 1.08, 0.3, z - 0.035], [x - 1.08, 0.3, z - 0.035], [x - 1.08, 0.82, z - 0.035], [x + 1.08, 0.82, z - 0.035], [255, 255, 255], A.ATLAS, uv); }

  // carts, iced-tea stand and seats beside the court
  function cart(x, z, name, s) {
    m.box(x - 0.45, 0.55, z - 0.8, x + 0.45, 1.05, z + 0.8, hex(0xd8432f), A.WALL, 1); m.box(x - 0.5, 1.05, z - 0.85, x + 0.5, 1.1, z + 0.85, hex(0xc9d0d0), A.METAL); m.box(x - 0.36, 1.1, z - 0.7, x + 0.36, 1.62, z + 0.7, hex(0xa9cdd2), A.GLASS); m.box(x - 0.4, 1.62, z - 0.74, x + 0.4, 1.68, z + 0.74, hex(0xd9dfde), A.METAL);
    for (let i = 0; i < 9; i++) m.tube([[x - s * 0.2, 1.72 + (i % 3) * 0.05, z - 0.6 + i * 0.13], [x + s * 0.18, 1.74 + (i % 3) * 0.05, z - 0.56 + i * 0.13]], [0.05, 0.05], hex(0xd9964a), A.WALL, 6);
    for (const q of [-0.45, 0.45]) { const ring = []; for (let i = 0; i <= 14; i++) { const w = i / 14 * 6.283; ring.push([x + q, 0.33 + Math.cos(w) * 0.3, z + 0.25 + Math.sin(w) * 0.3]); } m.tube(ring, 0.035, hex(0x26262b), A.WALL, 5); } for (const q of [-0.4, 0.4]) { m.tube([[x + q, 0, z - 0.7], [x + q, 2.35, z - 0.7]], 0.02, IRON, A.METAL, 4); m.tube([[x + q, 1, z + 0.7], [x + q, 2.35, z + 0.7]], 0.02, IRON, A.METAL, 4); }
    const y = 2.36; m.quad([x - 0.8, y, z + 1.1], [x + 0.8, y, z + 1.1], [x + 0.8, y + 0.22, z], [x - 0.8, y + 0.22, z], RED, A.AWNING, [0, 0, 1.6, 1]); m.quad([x + 0.8, y, z - 1.1], [x - 0.8, y, z - 1.1], [x - 0.8, y + 0.22, z], [x + 0.8, y + 0.22, z], RED, A.AWNING, [0, 0, 1.6, 1]);
    for (const q of [1, -1]) { const a = [x + q * 0.462, 0.6, z - q * -0.72], b = [x + q * 0.462, 0.6, z - q * 0.72]; m.quad(a, b, [b[0], 1.0, b[2]], [a[0], 1.0, a[2]], [255, 255, 255], A.ATLAS, atlas.at(name)); }
  }
  cart(5.75, -4.4, 'banhmi', 1); cart(-5.85, -8.3, 'che', -1); cart(-5.8, 8.6, 'banhmi', -1);
  for (const [x, z, c] of [[5.55, 0.2, RED], [5.55, 3.1, BLUE], [-5.6, -1.4, BLUE], [-5.55, 2.6, RED]]) { table(x, z, c, 0); }
  for (const [x, z, c] of SEATS) stool(x, z, hex(c), 0);
  for (const [x, z, c] of [[5.1, -0.35, 0xc9281f], [6.1, 0.6, 0xc9281f], [6.1, 2.8, 0x1f66b0], [-6.15, -1.7, 0x1f66b0], [-6.05, 2.9, 0xc9281f]]) stool(x, z, hex(c), 0);
  m.box(6.1, 0, 1.35, 6.5, 0.78, 1.95, hex(0x8a5b34), A.WALL); m.lathe(6.3, 0.78, 1.65, [[0.12, 0], [0.14, 0.2], [0.13, 0.32], [0.05, 0.38]], hex(0xd8d2c0), A.WALL, 10); { const x = 6.05; m.quad([x, 0.1, 1.9], [x, 0.1, 1.4], [x + 0.05, 0.74, 1.4], [x + 0.05, 0.74, 1.9], [255, 255, 255], A.ATLAS, atlas.at('menu')); }
  // big parasols over the tea stands
  for (const [x, z, c] of [[6.15, 1.7, 0xd8432f], [-6.2, 0.6, 0x1f7f9b]]) { m.tube([[x, 0, z], [x, 2.7, z]], 0.025, hex(0xe6e0d0), A.METAL, 5); m.lathe(x, 2.25, z, [[1.25, 0], [1.22, 0.06], [0.7, 0.38], [0.02, 0.6]], hex(c), A.AWNING, 16, 1, 1, 1); m.lathe(x, 0, z, [[0.3, 0], [0.3, 0.12], [0.05, 0.14]], hex(0x9a978c), A.WALL, 10); }

  crowd(m, atlas, {ROAD, CURB});

  // net: posts, tape and mesh
  for (const s of [-1, 1]) { m.lathe(s * 3.353, 0, 0, [[0.045, 0], [0.045, 0.94], [0, 0.96]], INKY, A.METAL, 8); m.box(s * 3.353 - 0.05, 0, -0.32, s * 3.353 + 0.05, 0.05, 0.32, INKY, A.METAL); }
  { const N = 22, top = x => { const k = Math.min(1, Math.abs(x) / 3.048); return 0.864 + 0.05 * k * k; };
    for (let i = 0; i < N; i++) { const a = -3.33 + 6.66 * i / N, b = -3.33 + 6.66 * (i + 1) / N; m.quad([a, 0.06, 0], [b, 0.06, 0], [b, top(b) - 0.04, 0], [a, top(a) - 0.04, 0], hex(0x20242a), A.NET, [a, 0.06, b, top(a)]);
      for (const z of [0.012, -0.012]) { const q = [[a, top(a) - 0.055, z], [b, top(b) - 0.055, z], [b, top(b), z], [a, top(a), z]]; z > 0 ? m.quad(...q, [250, 246, 232], A.PLAIN) : m.quad(q[1], q[0], q[3], q[2], [250, 246, 232], A.PLAIN); } m.quad([a, top(a), 0.012], [b, top(b), 0.012], [b, top(b), -0.012], [a, top(a), -0.012], [250, 246, 232], A.PLAIN); } }
  return m.done();
}

/** Stools the four spectators sit on: x, z, colour. */
export const SEATS = [[5.12, 0.62, 0xc9281f], [5.1, 3.35, 0x1f66b0], [-5.1, -1.05, 0x1f66b0], [-5.12, 2.25, 0xc9281f]];
