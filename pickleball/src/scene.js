// WebGL2 renderer. The children are drawn with the football game's own mesh and shaders
// (assets/kids.*, extracted by build.py); the street uses the shader below, written to match them.
import {buildStreet, signs, Mesh, MAT} from './street.js';

const PROJECT = `
vec4 project(vec3 p) {
  float dx = dot(p.xz - uEye.xy, uAngle.xy), dz = dot(p.xz - uEye.xy, vec2(-uAngle.y, uAngle.x));
  float up = uEye.w * p.y - uEye.z * dz, d = uLens.z - uEye.w * dz - uEye.z * p.y;
  return vec4((dx * uAngle.z - up * uAngle.w) * uLens.x, -((up * uAngle.z + dx * uAngle.w) * uLens.y + d * uLens.w), d - 4.0, d);   // near plane 2 m, upside down like the original
}`;
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform vec4 uEye, uLens, uAngle, uFrame, uLight;`;

const STREET_V = COMMON + `
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aUv; layout(location=2) in vec3 aNormal; layout(location=3) in float aExtra; layout(location=4) in vec4 aColor; layout(location=5) in uint aMat;
uniform float uInk, uCheer; uniform int uPass; uniform vec4 uMapS;
out vec3 vPos, vNormal; out vec2 vUv; out vec4 vColor; flat out int vMat; flat out float vExtra;` + PROJECT + `
void main() {
  vec3 p = aPos, n = aNormal; int m = int(aMat); float t = uFrame.x;
  if (m == ${MAT.LEAF} || m == ${MAT.CLUMP}) { float w = sin(t * 1.3 + p.x * 0.7 + p.z * 0.45) * 0.5 + sin(t * 2.9 + p.x * 2.1 + p.y * 1.7) * 0.22; p += vec3(0.055, 0.02, 0.04) * w * smoothstep(1.5, 5.0, p.y); if (m == ${MAT.LEAF}) p += vec3(0.014) * sin(t * 5.0 + aExtra * 40.0 + aUv.x * 3.0); }
  if (m == ${MAT.FLAG}) { float k = aExtra > 1.5 ? aUv.y : 1.0 - aUv.y; p.z += sin(t * 3.4 + p.x * 2.3 + p.z) * 0.09 * k; p.y += sin(t * 2.0 + p.x * 1.1) * 0.03; }
  if (m == ${MAT.ATLAS} && aExtra > 2.5) p.x += sin(t * 3.1 + p.z * 5.0) * 0.07;
  if (m == ${MAT.FOLK} && aExtra > 0.5) {                                            // spectators shift about, and jump and wave after a point
    float ph = aExtra * 0.39; p.x += sin(t * 1.1 + ph) * 0.016 * aPos.y; p.z += sin(t * 0.83 + ph * 1.7) * 0.012 * aPos.y;
    p.xz += vec2(0.7, 0.7) * sin(t * 6.5 + ph) * aUv.x * (0.03 + 0.07 * uCheer); p.y += sin(t * 9.0 + ph) * aUv.x * 0.03 * uCheer + abs(sin(t * 7.0 + ph)) * 0.16 * uCheer * step(0.4, fract(aExtra * 0.377)); }
  if (m == ${MAT.AWNING}) p.y += sin(t * 1.9 + p.z * 1.7) * 0.012;
  p += n * uInk; vPos = p; vNormal = n; vUv = aUv; vColor = aColor; vMat = m; vExtra = aExtra;
  if (uPass == 1) { vec2 q = (p.xz + vec2(1.56, 0.88) * p.y - uMapS.xy) * uMapS.zw; gl_Position = vec4(q, 1.0 - p.y / 9.0, 1.0); }            // sun map of the street
  else if (uPass >= 2) { vec2 ray = uPass == 3 ? vec2(-0.7, -0.33) : mix(vec2(-1.56, -0.88), vec2(0.637, -0.38), uFrame.w), q = (p.xz - ray * p.y - vec2(uLight.x, 0.0)) / uLight.y + 0.5;
    if (uFrame.w > 0.005) q.y = q.y * 0.5 + (uPass == 3 ? 0.5 : 0.0); gl_Position = vec4(q * 2.0 - 1.0, (0.975 - 0.22 * p.y) * 2.0 - 1.0, 1.0); }                       // same map as the children
  else { gl_Position = project(p); }
}`;

const NOISE = `
float hash(vec2 p) { vec3 a = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973)); a += dot(a, a.yxz + 33.33); return fract((a.x + a.y) * a.z); }
float noise(vec2 p) { vec2 c = floor(p), f = fract(p), s = f * f * (3.0 - 2.0 * f); return mix(mix(hash(c), hash(c + vec2(1, 0)), s.x), mix(hash(c + vec2(0, 1)), hash(c + 1.0), s.x), s.y); }
float fbm(vec2 p) { return 0.5 * noise(p) + 0.3 * noise(p * 2.13 + 7.1) + 0.2 * noise(p * 4.7 + 3.3); }`;
export const SUNMAP = `
uniform sampler2DShadow uStreetSun; uniform vec4 uMapS;
float streetSun(vec3 p, float soft) {
  vec2 q = ((p.xz + vec2(1.56, 0.88) * p.y - uMapS.xy) * uMapS.zw) * 0.5 + 0.5; float r = 1.0 - (p.y + 0.05) / 18.0; vec2 d = soft * uMapS.zw * 0.5; vec2 e = d * vec2(1.0, -1.0);
  return 0.2 * (texture(uStreetSun, vec3(q, r)) + texture(uStreetSun, vec3(q + d, r)) + texture(uStreetSun, vec3(q - d, r)) + texture(uStreetSun, vec3(q + e, r)) + texture(uStreetSun, vec3(q - e, r)));
}`;

const STREET_F = COMMON + `
in vec3 vPos, vNormal; in vec2 vUv; in vec4 vColor; flat in int vMat; flat in float vExtra; out vec4 color;
uniform sampler2D uAtlas, uSkyDay, uSkyNight; uniform sampler2DShadow uKids; uniform vec4 uMarks[6], uMen[8], uBall; uniform float uInk, uFocus; uniform vec2 uCut; uniform int uPass;` + NOISE + SUNMAP + `
const vec3 L = vec3(-0.760, 0.487, -0.429), INK = vec3(0.114, 0.092, 0.111);
float kidsLight(vec3 p, bool second) {
  vec2 ray = second ? vec2(-0.7, -0.33) : mix(vec2(-1.56, -0.88), vec2(0.637, -0.38), uFrame.w), q = (p.xz - ray * p.y - vec2(uLight.x, 0.0)) / uLight.y + 0.5;
  if (any(lessThan(q, vec2(0.004))) || any(greaterThan(q, vec2(0.996))) || p.y > 3.0) return 1.0; if (uFrame.w > 0.005) q.y = q.y * 0.5 + (second ? 0.5 : 0.0);
  float r = 0.975 - 0.22 * (p.y + 0.012); vec2 d = vec2(0.0005, 0.0002), e = vec2(-0.0002, 0.0005);
  return 0.25 * (texture(uKids, vec3(q + d, r)) + texture(uKids, vec3(q - d, r)) + texture(uKids, vec3(q + e, r)) + texture(uKids, vec3(q - e, r)));
}
vec3 lamps(vec3 p, vec3 n) {                                                       // street lamps: one every 17.6 m on each side
  vec3 sum = vec3(0.0);
  for (int s = 0; s < 2; s++) { float side = s == 0 ? -1.0 : 1.0, z0 = s == 0 ? -61.5 : -55.5, z = z0 + clamp(floor((p.z - z0) / 17.6 + 0.5), 0.0, 7.0) * 17.6; vec3 d = vec3(side * 5.65, 6.4, z) - p; float q = dot(d, d); sum += vec3(1.0, 0.70, 0.33) * (0.35 + 0.65 * max(0.0, dot(n, d) / sqrt(q))) * 21.0 / (q + 14.0) * smoothstep(-0.5, 1.5, d.y + 1.0); }
  return sum;
}
vec3 light(vec3 base, vec3 p, vec3 n, float wrap, float gloss) {
  float moon = uFrame.w, facing = smoothstep(-0.05 - wrap, 0.22, dot(n, L)), s = facing > 0.0 && moon < 1.0 ? facing * streetSun(p + n * 0.05 + vec3(0.05, 0.0, 0.05) * (hash(floor(p.xz * 90.0 + p.y * 40.0)) - 0.5), 0.055) : 0.0;
  float kids = kidsLight(p + n * 0.02, false); s *= mix(1.0, kids, step(moon, 0.5));
  vec3 fill = mix(vec3(0.50, 0.53, 0.64), vec3(0.70, 0.745, 0.85), 0.5 + 0.5 * n.y) + vec3(0.17, 0.11, 0.05) * max(0.0, -n.y + 0.25 * (1.0 - abs(n.y))) , day = base * mix(fill, vec3(1.27, 1.12, 0.88), s);
  day += gloss * s * vec3(1.0, 0.85, 0.6) * 0.18;
  if (moon <= 0.0) return day;
  float a = kids, b = kidsLight(p + n * 0.02, true); vec3 glow = lamps(p, n); vec2 pole = max(abs(p.xz) - vec2(3.4, 7.6), 0.0); float field = exp(-dot(pole, pole) * 0.05);
  vec3 flood = vec3(0.86, 0.86, 0.74) * field * (0.12 + 0.44 * a * max(0.0, dot(n, normalize(vec3(0.637, 1.0, -0.38)))) + 0.44 * b * max(0.0, dot(n, normalize(vec3(-0.7, 1.0, -0.33)))));
  float shop = exp(-max(0.0, 9.9 - abs(p.x)) * 0.75) * exp(-max(0.0, p.y - 0.4) * 0.55);
  vec3 night = base * vec3(0.150, 0.225, 0.42) + vec3(0.010, 0.014, 0.030) + base * (glow * 0.62 + flood * 1.05 + vec3(1.0, 0.62, 0.26) * shop * 0.55);
  return mix(day, night, moon);
}
vec3 mark(vec3 c, vec2 p) {
  for (int i = 0; i < 6; i++) { vec4 m = uMarks[i]; if (m.w == 0.0) continue; vec2 d = p - m.xy; float r = length(d), a = atan(d.y, d.x), rough = 0.012 * sin(a * 7.0 + float(i)) + 0.010 * sin(a * 17.0), w = fwidth(r) + 0.004;
    if (m.w < 3.5) { float R = m.z + rough, k = 1.0 - smoothstep(0.022, 0.022 + w, abs(r - R)); k = max(k, (1.0 - smoothstep(0.012, 0.012 + w, abs(r - R * 0.80 + rough))) * step(0.0, sin(a * 3.0 + uFrame.x * 2.0))); c = mix(c, m.w < 1.5 ? vec3(1.0, 0.86, 0.16) : m.w < 2.5 ? vec3(0.98, 0.93, 0.80) : vec3(0.35, 0.90, 0.82), k * 0.92); }
    else { float R = m.z, k = 1.0 - smoothstep(0.02, 0.02 + w, abs(r - R)); k = max(k, 1.0 - smoothstep(0.05, 0.05 + w, r)); c = mix(c, vec3(1.0, 0.42, 0.20), k * 0.85); } }
  return c;
}
float line(float d, float w, float aa) { return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
vec3 ground(vec2 p, out float gloss) {
  float big = fbm(p * 0.23), mid = fbm(p * 1.1 + 5.0), grit = hash(floor(p * 60.0)), fine = noise(p * 26.0), far = clamp(1.0 - fwidth(p.y) * 14.0, 0.0, 1.0);
  vec3 c = mix(vec3(0.42, 0.405, 0.43), vec3(0.60, 0.565, 0.53), 0.55 * big + 0.45 * mid); c *= 0.92 + (0.12 * fine + 0.10 * (grit - 0.5)) * far;
  vec2 cell = floor(p / vec2(3.35, 5.2)); if (hash(cell + 3.0) > 0.72) { vec2 f = abs(fract(p / vec2(3.35, 5.2)) - 0.5); c *= mix(1.0, 0.80, smoothstep(0.40, 0.38, max(f.x, f.y) + 0.02 * noise(p * 3.0))); }       // patched asphalt
  float crack = abs(noise(p * 0.62 + vec2(noise(p * 2.1), noise(p.yx * 2.3)) * 0.9) - 0.5); c = mix(c, c * 0.70, (1.0 - smoothstep(0.002, 0.008 + fwidth(p.y) * 0.3, crack)) * smoothstep(0.55, 0.7, noise(p * 0.5 + 9.0)) * far);
  float aa = max(fwidth(p.x), 0.004), ab = max(fwidth(p.y), 0.004), ax = abs(p.x), az = abs(p.y);
  if (az > 11.0) c = mix(c, vec3(0.93, 0.88, 0.74), line(p.x, 0.07, aa) * step(0.42, fract(p.y / 4.2)) * (0.55 + 0.4 * mid));                                                                              // dashes down the road
  float edge = 0.10 * (noise(p * 2.3) - 0.5) + 0.05 * (noise(p * 9.0) - 0.5), apron = smoothstep(0.03, -0.03, max(ax - 4.05, az - 8.35) + edge); gloss = 0.0;
  if (apron > 0.0) {
    float inside = smoothstep(0.01, -0.01, max(ax - 3.048, az - 6.706)), kitchen = inside * step(az, 2.134), wear = smoothstep(0.30, 0.62, fbm(p * vec2(1.9, 1.3) + 2.0) + 0.28 * noise(p * 11.0) - 0.10), sweep = noise(vec2(p.x * 7.0, p.y * 0.9)) * 0.5 + noise(vec2(p.x * 21.0, p.y * 2.0)) * 0.5;
    vec3 paint = mix(vec3(0.205, 0.455, 0.335), vec3(0.120, 0.445, 0.520), inside); paint = mix(paint, vec3(0.80, 0.44, 0.275), kitchen); paint *= 0.90 + 0.20 * sweep; paint *= 0.95 + 0.10 * fine;
    c = mix(c, paint, apron * mix(0.42, 0.94, wear) * mix(0.82, 1.0, inside)); gloss = 0.35 * apron;
    float w = 0.030, l = 0.0; if (az < 6.76) l = max(l, line(ax - 3.023, w, aa)); if (ax < 3.075) { l = max(l, line(az - 6.681, w, ab)); l = max(l, line(az - 2.109, w, ab)); if (az > 2.1 && az < 6.7) l = max(l, line(p.x, w, aa)); }
    c = mix(c, vec3(0.985, 0.965, 0.89), l * (0.80 + 0.20 * wear) * (0.88 + 0.14 * fine));
  }
  for (int i = 0; i < 2; i++) { vec2 m = i == 0 ? vec2(4.9, -9.6) : vec2(-3.6, 17.0); float r = length(p - m); if (r < 0.42) { c = mix(vec3(0.33, 0.31, 0.32), vec3(0.45, 0.42, 0.41), step(0.5, fract((p.x + p.y) * 9.0)) * step(0.5, fract((p.x - p.y) * 9.0))); c *= smoothstep(0.42, 0.38, r) * 0.6 + 0.4; } }
  vec2 g = p * 1.7, id = floor(g); float h = hash(id + 0.7); if (h > 0.80 && (ax > 3.2 || az > 6.9)) { vec2 f = fract(g) - 0.5 - 0.3 * vec2(hash(id + 1.1) - 0.5, hash(id + 2.2) - 0.5); float a = h * 90.0; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f; float leaf = 1.0 - smoothstep(0.05, 0.07, length(f * vec2(1.0, 2.4)) ); c = mix(c, h > 0.93 ? vec3(0.90, 0.33, 0.14) : h > 0.87 ? vec3(0.85, 0.66, 0.24) : vec3(0.50, 0.58, 0.26), leaf); }   // fallen leaves and petals
  return c;
}
vec3 sky(vec3 d) {
  float moon = uFrame.w, a = atan(d.x, -d.z) / 6.2831853, u = abs(fract(a * 2.0 + 0.23) * 2.0 - 1.0), v = clamp(1.0 - d.y * 1.9, 0.0, 1.0);
  vec3 pic = mix(texture(uSkyDay, vec2(u * 0.98 + 0.01, v)).rgb, texture(uSkyNight, vec2(u * 0.98 + 0.01, v)).rgb, moon), top = mix(vec3(0.16, 0.51, 0.87), vec3(0.035, 0.075, 0.21), moon), low = mix(vec3(0.80, 0.88, 0.88), vec3(0.17, 0.24, 0.45), moon);
  vec3 c = mix(pic, top, smoothstep(0.36, 0.52, d.y)); c = mix(low, c, smoothstep(-0.02, 0.03, d.y)); return c;
}
void main() {
  if (uPass != 0) { if (vMat == ${MAT.LEAF}) { vec2 q = vUv - 0.5; float k = 0.0; for (int i = 0; i < 4; i++) { float a = float(i) * 1.7 + vExtra * 6.0; vec2 f = q - 0.24 * vec2(cos(a), sin(a)); f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; k = max(k, 1.0 - length(f * vec2(3.6, 7.5))); } if (k < 0.0) discard; } if (vMat == ${MAT.ATLAS} && vExtra > 1.5 && vExtra < 2.5 && texture(uAtlas, vUv).a < 0.5) discard; if (vMat == ${MAT.SKY} || vMat == ${MAT.FAR} || vMat == ${MAT.NET}) discard; color = vec4(1.0); return; }
  if ((vPos.x > uCut.x || vPos.z * uCut.y > 9.2) && vMat != ${MAT.GROUND} && vMat != ${MAT.PAVE} && vMat != ${MAT.SKY}) discard;                                   // side view: look through the near houses, and through what hangs behind the player
  vec3 p = vPos, n = normalize(vNormal), base = vColor.rgb, eye = vec3(uEye.x - uAngle.y * uEye.w * uLens.z, uEye.z * uLens.z, uEye.y + uAngle.x * uEye.w * uLens.z), v = normalize(eye - p); float moon = uFrame.w, dist = length(eye - p), alpha = 1.0, wrap = 0.0, gloss = 0.0, blur = smoothstep(17.0, 46.0, dist) * 0.62; vec3 c;
  if (uInk > 0.0) { color = vec4(INK, 0.0); return; }
  if (vMat == ${MAT.SKY}) { color = vec4(sky(-v), 0.35); return; }
  vec2 q = abs(n.y) > 0.6 ? p.xz : abs(n.x) > 0.6 ? p.zy : p.xy; float grain = 0.915 + 0.13 * noise(q * 4.28) + 0.05 * noise(q * vec2(17.0, 5.0));
  if (vMat == ${MAT.GROUND}) { base = ground(p.xz, gloss); float men = 1.0; for (int i = 0; i < 8; i++) { vec2 d = p.xz - uMen[i].xy; men *= 1.0 - 0.34 * uMen[i].z * exp(-dot(d, d) * 11.0); } vec2 bd = p.xz - uBall.xz; float bs = smoothstep(uBall.w * 1.25, uBall.w * 0.7, length(bd - vec2(1.56, 0.88) * (1.0 - moon) * uBall.y)); men *= 1.0 - 0.55 * bs; if (moon < 0.5) { float under = smoothstep(uBall.w * 1.6, 0.0, length(bd)); men *= 1.0 - 0.28 * under; } c = light(base, p, n, 0.0, gloss * 0.4) * men; c = mark(c, p.xz); }
  else if (vMat == ${MAT.PAVE}) { vec2 g = p.xz * 2.5; vec2 f = fract(g); float gap = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)), h = hash(floor(g)); base = mix(base, h > 0.5 ? vec3(0.80, 0.55, 0.43) : vec3(0.80, 0.72, 0.60), 0.45) * (0.88 + 0.2 * hash(floor(g) + 4.0)) * grain; base *= mix(0.72, 1.0, smoothstep(0.02, 0.05 + fwidth(g.x), gap)); c = light(base, p, n, 0.0, 0.1); }
  else if (vMat == ${MAT.WALL}) {
    base *= grain; if (vExtra > 2.5) { float stain = fbm(vec2(q.x * 0.9, q.y * 0.35)); base = mix(base, base * vec3(0.70, 0.69, 0.66), smoothstep(0.52, 0.78, stain) * 0.75); base = mix(base, vec3(0.93, 0.90, 0.80), smoothstep(0.68, 0.74, fbm(q * 1.7 + vExtra)) * 0.35); float damp = smoothstep(1.3, 0.1, p.y) * noise(q * vec2(2.4, 5.0)); base *= 1.0 - 0.32 * damp; }
    c = light(base, p, n, 0.0, 0.0); }
  else if (vMat == ${MAT.BARK}) { float r = noise(vec2(atan(n.z, n.x) * 4.0, p.y * 1.6)) * 0.6 + noise(vec2(atan(n.z, n.x) * 11.0, p.y * 5.0)) * 0.4; base *= 0.65 + 0.65 * r; c = light(base, p, n, 0.1, 0.0); }
  else if (vMat == ${MAT.LEAF} || vMat == ${MAT.CLUMP}) {
    if (vMat == ${MAT.LEAF}) { vec2 f0 = vUv - 0.5; float k = -1.0, vein = 0.0; for (int i = 0; i < 4; i++) { float a = float(i) * 1.7 + vExtra * 6.0; vec2 f = f0 - 0.24 * vec2(cos(a), sin(a)); f = mat2(cos(a), -sin(a), sin(a), cos(a)) * f; float e = 1.0 - length(f * vec2(3.6, 7.5)); if (e > k) { k = e; vein = f.y; } } if (k < 0.0) discard; base *= 0.94 + 0.16 * step(0.0, vein); }
    float s = smoothstep(-0.25, 0.45, dot(n, L) + 0.35 * (hash(vec2(vExtra * 77.0, 1.0)) - 0.5)) * streetSun(p + L * 0.75, 0.35), green = step(base.r, base.g * 1.15); vec3 deep = base * vec3(0.44, 0.56, 0.52), open = base * vec3(1.32, 1.22, 0.86); c = mix(deep, mix(open, vec3(0.99, 0.87, 0.36), 0.22 * green * step(0.86, hash(vec2(vExtra * 31.0, 7.0)))), s);
    c = mix(c, base * vec3(0.12, 0.21, 0.30) + base * lamps(p, n) * 0.42, moon); }
  else if (vMat == ${MAT.TILE}) { vec2 g = vec2(vUv.x * 4.2, vUv.y * 9.0); float row = floor(g.y), f = fract(g.x + 0.5 * mod(row, 2.0)), y = fract(g.y); base *= 0.80 + 0.36 * hash(vec2(floor(g.x + 0.5 * mod(row, 2.0)), row)); base *= mix(1.0, 0.62 + 0.45 * sin(f * 3.14159) * (0.55 + 0.45 * y), clamp(1.2 - fwidth(g.y) * 2.0, 0.0, 1.0)); c = light(base * grain, p, n, 0.0, 0.0); }
  else if (vMat == ${MAT.TIN}) { float w = sin(vUv.x * 42.0); float rust = smoothstep(0.52, 0.7, fbm(vUv * vec2(1.3, 2.0) + p.z * 0.3)); base = mix(base, vec3(0.62, 0.34, 0.20), rust * 0.7) * (0.86 + 0.18 * w * clamp(1.0 - fwidth(vUv.x) * 12.0, 0.0, 1.0)); c = light(base * grain, p, n, 0.0, 0.5); }
  else if (vMat == ${MAT.AWNING}) { float s = step(0.5, fract(vUv.x * 2.6)); base = mix(base, vec3(0.97, 0.93, 0.83), s) * grain; c = light(base, p, n, 0.25, 0.0); c = mix(c, c + base * vec3(0.30, 0.20, 0.10), step(n.y, 0.0) * (1.0 - moon)); }
  else if (vMat == ${MAT.ATLAS}) { vec4 t = texture(uAtlas, vUv); if (vExtra > 1.5 && vExtra < 2.5) { if (t.a < 0.5) discard; t.rgb = base; } base = t.rgb; c = light(base, p, n, 0.0, 0.0); if (vExtra > 0.5 && vExtra < 1.5) { c = mix(max(c, base * 0.62), base * vec3(1.35, 1.02, 0.62), moon); } else c = mix(c, c + base * vec3(0.34, 0.27, 0.18), moon); }
  else if (vMat == ${MAT.SHUTTER}) { float w = abs(fract(vUv.y * 9.0) - 0.5); base *= grain * (0.78 + 0.44 * w * clamp(1.4 - fwidth(vUv.y) * 16.0, 0.0, 1.0)); c = light(base, p, n, 0.0, 0.1); }
  else if (vMat == ${MAT.GLASS}) { c = mix(light(base, p, n, 0.0, 0.8), vec3(1.0, 0.86, 0.55), 0.18 + 0.5 * moon); }
  else if (vMat == ${MAT.LAMP}) { c = mix(light(base, p, n, 0.4, 0.2) + base * 0.16, base * vec3(1.5, 1.2, 0.9) + vec3(0.22, 0.12, 0.02), moon); }
  else if (vMat == ${MAT.METAL}) { c = light(base * grain, p, n, 0.0, 0.6); c += vec3(0.10, 0.12, 0.13) * (1.0 - moon) * pow(1.0 - max(0.0, dot(n, v)), 3.0); }
  else if (vMat == ${MAT.FLAG}) { c = light(base * grain, p, n, 0.5, 0.0); c += base * vec3(0.12, 0.08, 0.02) * (1.0 - moon); }
  else if (vMat == ${MAT.FAR}) { vec2 g = q * 0.42; float win = step(0.35, fract(g.x)) * step(0.45, fract(g.y)); c = mix(base * vec3(1.02, 1.0, 0.95), base * vec3(0.16, 0.25, 0.46), moon); if (abs(n.y) < 0.5 && abs(p.z) < 125.0) c = mix(c, mix(c * 0.82, hash(floor(g)) > 0.62 ? vec3(1.0, 0.75, 0.32) : c * 0.8, moon), win); }
  else if (vMat == ${MAT.BALL}) { vec3 h = vec3(vUv * vec2(26.0, 13.0), 0.0); float hole = 1.0 - smoothstep(0.16, 0.30, length(fract(vUv * vec2(9.0, 5.0)) - 0.5)); float s = smoothstep(-0.2, 0.15, dot(n, normalize(vec3(-0.6, 0.75, -0.1) + v * 0.4))); c = mix(vec3(0.72, 0.70, 0.10), vec3(0.97, 1.0, 0.24), s) * (1.0 - 0.45 * hole); c = mix(c, c * 0.92 + 0.08, moon); }
  else if (vMat == ${MAT.NET}) { vec2 g = vUv * 21.0; vec2 f = abs(fract(g) - 0.5), w = fwidth(g); float thin = max(smoothstep(0.5 - 0.09 - w.x, 0.5 - 0.05, f.x), smoothstep(0.5 - 0.09 - w.y, 0.5 - 0.05, f.y)); alpha = mix(max(thin * 0.9, 0.16), 0.40, smoothstep(0.25, 0.8, max(w.x, w.y))); c = light(base, p, n, 1.0, 0.0); }
  else { c = light(base, p, n, 0.3, 0.0); alpha = vColor.a; }
  if (vMat != ${MAT.FAR}) { float air = smoothstep(18.0, 120.0, dist); c = mix(c, mix(vec3(0.74, 0.83, 0.86), vec3(0.13, 0.19, 0.39), moon), air * 0.50); }
  else blur = 0.5;
  color = vec4(c, uFocus > 1.5 ? alpha : blur * uFocus);
}`;

const SCREEN_V = `#version 300 es
out vec2 uv; void main() { vec2 p = vec2(float(gl_VertexID & 1) * 4.0 - 1.0, float(gl_VertexID & 2) * 2.0 - 1.0); uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const DOWN_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 c; uniform sampler2D uTex; uniform vec2 uStep; uniform float uMode, uMoon;
void main() { vec4 a = texture(uTex, uv + uStep), b = texture(uTex, uv - uStep), d = texture(uTex, uv + uStep * vec2(1, -1)), e = texture(uTex, uv - uStep * vec2(1, -1)); c = (a + b + d + e) * 0.25;
  if (uMode > 0.5) { float l = dot(c.rgb, vec3(0.36, 0.54, 0.1)); c.rgb *= smoothstep(0.68 - 0.17 * uMoon, 1.05, l); } }`;
const BLUR_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 c; uniform sampler2D uTex; uniform vec2 uStep;
void main() { c = texture(uTex, uv) * 0.227; c += (texture(uTex, uv + uStep * 1.385) + texture(uTex, uv - uStep * 1.385)) * 0.316; c += (texture(uTex, uv + uStep * 3.231) + texture(uTex, uv - uStep * 3.231)) * 0.0703; }`;
const FINAL_F = `#version 300 es
precision highp float; in vec2 uv; out vec4 o; uniform sampler2D uTex, uSoft, uGlow; uniform highp sampler2D uDepth; uniform vec4 uFrame; uniform float uMenu;
float far(vec2 p) { return 2.0 / max(1.0 - texture(uDepth, p).r, 1e-5); }
void main() { vec2 p = vec2(uv.x, 1.0 - uv.y), px = 1.0 / uFrame.yz * max(1.0, uFrame.z / 900.0); vec4 a = texture(uTex, p); vec3 c = a.rgb;
  float d = far(p), e = abs(far(p + vec2(px.x, 0.0)) + far(p - vec2(px.x, 0.0)) - 2.0 * d) + abs(far(p + vec2(0.0, px.y)) + far(p - vec2(0.0, px.y)) - 2.0 * d);       // thin ink line where the depth jumps
  c = mix(c, c * vec3(0.46, 0.40, 0.47), smoothstep(0.035, 0.12, e / d) * 0.72 * (1.0 - smoothstep(26.0, 80.0, d)));
  vec3 s = texture(uSoft, p).rgb; c = mix(c, s, clamp(a.a * 0.9 + uMenu, 0.0, 0.92)); c += texture(uGlow, p).rgb * mix(0.34, 0.62, uFrame.w);
  float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(vec3(l), c, 1.03); c = mix(c, c * c * (3.0 - 2.0 * c), 0.15); vec2 v = uv - 0.5; c *= 1.0 - dot(v, v) * 0.42;
  c += (fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))) - 0.5) * 0.006; o = vec4(c, 1.0); }`;

const KID_BLOCKS = {Lens_block_0Vertex: 0, Lens_block_0Fragment: 0, Skeletons_block_1Vertex: 1, Skeletons_block_1Fragment: 1};
const POT = 2048;

/** The football park paints its own tree shade on the children; give them the shade of our houses instead. */
export function adaptKidShader(src) {
  const at = src.indexOf('float canopy('); if (at < 0) return src;
  let i = src.indexOf('{', at), depth = 0, end = i; do { if (src[end] === '{') depth++; if (src[end] === '}') depth--; end++; } while (depth);
  return src.slice(0, at) + SUNMAP.replace('uniform sampler2DShadow', 'uniform highp sampler2DShadow') + '\nfloat canopy(vec3 p) { return (1.0 - streetSun(p, 0.07)) * (1.0 - _group_0_binding_0_fs.frame.w); }' + src.slice(end);
}

export async function createScene(canvas, {assets = 'assets/', fonts, low = false}) {
  const gl = canvas.getContext('webgl2', {antialias: false, alpha: false, powerPreference: 'high-performance'}); if (!gl) throw Error('webgl2');
  const get = (u, kind) => fetch(assets + u).then(r => { if (!r.ok) throw Error(u + ' ' + r.status); return r[kind](); });
  const image = u => get(u, 'blob').then(createImageBitmap);
  const [kids, kidIndex, kidSrc, skyDay, skyNight] = await Promise.all([get('kids.bin', 'arrayBuffer'), get('kids-index.bin', 'arrayBuffer'), get('kids.json', 'json'), image('sky-day.jpg'), image('sky-night.jpg')]);

  const program = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); p[t] = h; gl.attachShader(p, h); } gl.linkProgram(p); return p; };
  const ready = p => { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('shader: ' + (gl.getShaderInfoLog(p[gl.VERTEX_SHADER]) || gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]) || gl.getProgramInfoLog(p))); const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); } p.u = u; for (const k in KID_BLOCKS) { const b = gl.getUniformBlockIndex(p, k); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, b, KID_BLOCKS[k]); } return p; };
  const EMPTY = '#version 300 es\nprecision mediump float; void main() {}';
  const P = {street: program(STREET_V, STREET_F), kidShadow: program(kidSrc.shadow, EMPTY), paint: program(kidSrc.paint, adaptKidShader(kidSrc.paintInk)), line: program(kidSrc.line, adaptKidShader(kidSrc.lineInk)), down: program(SCREEN_V, DOWN_F), blur: program(SCREEN_V, BLUR_F), final: program(SCREEN_V, FINAL_F)};
  for (const k in P) ready(P[k]);

  const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const texture = (src, mip = true, wrap = gl.CLAMP_TO_EDGE) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); if (mip && aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); return t; };
  const atlas = signs(fonts), T = {atlas: texture(atlas.canvas), day: texture(skyDay), night: texture(skyNight)};
  const depthMap = size => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, size, size); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return {t, f, size}; };
  const kidMap = depthMap(POT), sunMap = depthMap(low ? 2048 : 4096);

  // vertex layouts
  const layout = (vertices, indices, usage) => { const a = gl.createVertexArray(), v = gl.createBuffer(), i = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, vertices, usage); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, usage); for (let k = 0; k < 6; k++) gl.enableVertexAttribArray(k); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 32, 12); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 32, 20); gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 32, 23); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 32, 24); gl.vertexAttribIPointer(5, 1, gl.UNSIGNED_BYTE, 32, 28); return {a, v, i}; };
  const street = buildStreet(atlas), town = layout(street.vertices, street.indices, gl.STATIC_DRAW), dyn = new Mesh(9000, 16000), live = layout(9000 * 32, 16000 * 12, gl.DYNAMIC_DRAW);
  const crew = (() => {
    const h = new Uint32Array(kids, 0, 2), nV = h[0], nT = h[1], f = new Float32Array(kids, 8, nV * 6), tab = new DataView(kids, 8 + nV * 24, nT * 16), which = new Uint16Array(kids, 8 + nV * 24 + nT * 16, nV), out = new ArrayBuffer(nV * 40), of = new Float32Array(out), ou = new Uint32Array(out);
    for (let i = 0; i < nV; i++) { const o = i * 10, w = which[i] * 16; for (let k = 0; k < 6; k++) of[o + k] = f[i * 6 + k]; for (let k = 0; k < 3; k++) of[o + 6 + k] = tab.getFloat32(w + k * 4, true); ou[o + 9] = tab.getUint32(w + 12, true); }
    const a = gl.createVertexArray(), v = gl.createBuffer(), i = gl.createBuffer(), ids = gl.createBuffer(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, out, gl.STATIC_DRAW); for (let k = 0; k < 5; k++) gl.enableVertexAttribArray(k);
    for (let k = 0; k < 3; k++) gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 40, k * 12); gl.vertexAttribIPointer(4, 1, gl.UNSIGNED_INT, 40, 36); gl.bindBuffer(gl.ARRAY_BUFFER, ids); gl.bufferData(gl.ARRAY_BUFFER, 64, gl.DYNAMIC_DRAW); gl.vertexAttribIPointer(3, 1, gl.UNSIGNED_INT, 4, 0); gl.vertexAttribDivisor(3, 1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(kidIndex, 0, 123060), gl.STATIC_DRAW); return {a, ids, count: 123060};
  })();
  gl.bindVertexArray(null);
  const lensData = new Float32Array(124), bones = new Float32Array(2052), lensBuf = gl.createBuffer(), boneBuf = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, lensBuf); gl.bufferData(gl.UNIFORM_BUFFER, 496, gl.DYNAMIC_DRAW); gl.bindBuffer(gl.UNIFORM_BUFFER, boneBuf); gl.bufferData(gl.UNIFORM_BUFFER, 8208, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, lensBuf); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, boneBuf);

  // render targets
  let W = 0, H = 0, R = {}; const maxSamples = gl.getParameter(gl.MAX_SAMPLES);
  const target = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return {t, f, w, h}; };
  function resize(w, h) {
    if (w === W && h === H) return; for (const k in R) { if (R[k].t) gl.deleteTexture(R[k].t); if (R[k].d) gl.deleteTexture(R[k].d); for (const b of R[k].rb || []) gl.deleteRenderbuffer(b); gl.deleteFramebuffer(R[k].f); } W = canvas.width = w; H = canvas.height = h; R = {};
    const f = gl.createFramebuffer(), rb = [gl.createRenderbuffer(), gl.createRenderbuffer()], n = Math.min(low ? 2 : 4, maxSamples); gl.bindFramebuffer(gl.FRAMEBUFFER, f); [gl.RGBA8, gl.DEPTH_COMPONENT24].forEach((k, i) => { gl.bindRenderbuffer(gl.RENDERBUFFER, rb[i]); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, k, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, i ? gl.DEPTH_ATTACHMENT : gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb[i]); }); R.ms = {f, rb};
    R.flat = target(w, h); const d = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, d); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); R.flat.d = d;
    const qw = Math.ceil(w / 4), qh = Math.ceil(h / 4); for (const k of ['soft', 'glow', 'tmp']) R[k] = target(qw, qh);
  }

  const MAPS = [11, 0, 1 / 24, 1 / 68], bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  const lens = {eye: [0, 0, 0.3, 0.954], proj: [1, 2, 12, 0], angle: [1, 0, 1, 0], frame: [0, 1, 1, 0], light: [0, 24, 8, -1]};
  const useStreet = (pass, ink = 0, focus = 1) => { const p = P.street, u = p.u; gl.useProgram(p); gl.uniform4fv(u.uEye, lens.eye); gl.uniform4fv(u.uLens, lens.proj); gl.uniform4fv(u.uAngle, lens.angle); gl.uniform4fv(u.uFrame, lens.frame); gl.uniform4fv(u.uLight, lens.light); gl.uniform4fv(u.uMapS, MAPS); gl.uniform1i(u.uPass, pass); gl.uniform1f(u.uCheer, lens.cheer || 0); gl.uniform1f(u.uInk, ink); gl.uniform1f(u.uFocus, focus); gl.uniform2f(u.uCut, 1e3, 0); };
  const draw = (g, from, count) => { if (count <= 0) return; gl.bindVertexArray(g.a); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, from * 4); };
  { const u = P.street.u; gl.useProgram(P.street); gl.uniform1i(u.uAtlas, 0); gl.uniform1i(u.uSkyDay, 1); gl.uniform1i(u.uSkyNight, 2); gl.uniform1i(u.uKids, 3); gl.uniform1i(u.uStreetSun, 4); for (const k of ['paint', 'line']) { gl.useProgram(P[k]); const q = P[k].u; if (q._group_1_binding_0_fs) gl.uniform1i(q._group_1_binding_0_fs, 3); if (q.uStreetSun) gl.uniform1i(q.uStreetSun, 4); if (q.uMapS) gl.uniform4fv(q.uMapS, MAPS); } }
  gl.frontFace(gl.CCW);

  let baked = false;
  function bake() {                                                                  // the sun does not move: one shadow map for the whole street
    baked = true; bind(0, T.atlas); bind(3, null); bind(4, null); gl.bindFramebuffer(gl.FRAMEBUFFER, sunMap.f); gl.viewport(0, 0, sunMap.size, sunMap.size); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); const save = lens.frame[0]; lens.frame[0] = 0; useStreet(1); draw(town, 0, street.blend); lens.frame[0] = save;
  }

  /** view: {x, z, pitch, yaw, dist, zoom, shift, time, night, menu}; kids: Float32Array of joints; order: ids to draw */
  function render(view, joints, order, marks, men, ball) {
    const asp = W / H; lens.eye = [view.x, view.z, Math.sin(view.pitch), Math.cos(view.pitch)]; lens.proj = [view.zoom / asp, view.zoom, view.dist, view.shift || 0]; lens.angle = [Math.cos(view.yaw), Math.sin(view.yaw), Math.cos(view.roll || 0), Math.sin(view.roll || 0)]; lens.frame = [view.time, W, H, view.night];
    lens.light = [0, 24, 8, view.highlight ?? -1]; lens.cheer = view.cheer || 0; const night = view.night > 0.005;
    lensData.set(lens.eye, 0); lensData.set(lens.proj, 4); lensData.set(lens.frame, 8); lensData.set([0, 0, 0, 0], 12); lensData.set(lens.angle, 16); lensData.set(lens.light, 20); lensData.set([ball[0], ball[1], ball[2], 0], 24);
    gl.bindBuffer(gl.UNIFORM_BUFFER, lensBuf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, lensData); bones.set(joints); bones[1920] = 0; bones.set([28.71, 0, 4.06, 0, 0.994, -0.112, 1, 0], 2044); gl.bindBuffer(gl.UNIFORM_BUFFER, boneBuf); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, bones);
    const ids = new Uint32Array(16); order.forEach((k, i) => { ids[i] = k; ids[order.length + i] = k + 8; }); gl.bindBuffer(gl.ARRAY_BUFFER, crew.ids); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ids);
    const d = dyn.done(); gl.bindVertexArray(live.a); gl.bindBuffer(gl.ARRAY_BUFFER, live.v); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.vertices); gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER, 0, d.indices);
    if (!baked) bake();
    // shadows of the children and what they hold
    bind(3, null); gl.bindFramebuffer(gl.FRAMEBUFFER, kidMap.f); gl.viewport(0, 0, POT, POT); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.useProgram(P.kidShadow); gl.bindVertexArray(crew.a); gl.drawElementsInstanced(gl.TRIANGLES, crew.count, gl.UNSIGNED_SHORT, 0, order.length * (night ? 2 : 1)); useStreet(2); draw(live, 0, d.solid); if (night) { useStreet(3); draw(live, 0, d.solid); }
    bind(0, T.atlas); bind(1, T.day); bind(2, T.night); bind(3, kidMap.t); bind(4, sunMap.t);
    // picture
    gl.bindFramebuffer(gl.FRAMEBUFFER, R.ms.f); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.CULL_FACE);
    gl.useProgram(P.paint); gl.bindVertexArray(crew.a); gl.frontFace(gl.CW); gl.cullFace(gl.BACK); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ZERO); gl.drawElementsInstanced(gl.TRIANGLES, crew.count, gl.UNSIGNED_SHORT, 0, order.length);
    gl.useProgram(P.line); gl.cullFace(gl.FRONT); gl.drawElementsInstanced(gl.TRIANGLES, crew.count, gl.UNSIGNED_SHORT, 0, order.length); gl.disable(gl.BLEND);
    useStreet(0, 0, 0); const u = P.street.u; gl.uniform4fv(u.uMarks, marks); gl.uniform4fv(u.uMen, men); gl.uniform4fv(u.uBall, ball); gl.cullFace(gl.BACK); draw(live, 0, d.solid); useStreet(0, 0.011, 0); gl.cullFace(gl.FRONT); draw(live, 0, d.solid); gl.cullFace(gl.BACK);
    const cut = [view.cut ?? 1e3, view.back || 0]; useStreet(0, 0, view.focus ?? 1); gl.uniform2fv(u.uCut, cut); draw(town, 0, street.solid); gl.disable(gl.CULL_FACE); draw(town, street.solid, street.blend - street.solid);
    useStreet(0, 0, 2); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.uniform2fv(u.uCut, cut); draw(town, street.blend, street.count - street.blend); gl.depthMask(false); draw(live, d.solid, d.count - d.solid); gl.depthMask(true); gl.disable(gl.BLEND); gl.frontFace(gl.CCW);
    // finish: soften the distance, glow, grade
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, R.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, R.flat.f); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(null);
    const pass = (p, from, to, step, extra) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); bind(0, from.t); gl.uniform1i(p.u.uTex, 0); gl.uniform2fv(p.u.uStep, step); extra?.(p.u); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const s = R.soft, k = Math.max(1, H / 900), softness = (view.menu ? 2.6 : 1) * k; pass(P.down, R.flat, s, [1 / W, 1 / H], u => { gl.uniform1f(u.uMode, 0); gl.uniform1f(u.uMoon, 0); }); pass(P.down, R.flat, R.glow, [1.5 / W, 1.5 / H], u => { gl.uniform1f(u.uMode, 1); gl.uniform1f(u.uMoon, view.night); });
    pass(P.blur, s, R.tmp, [softness * 0.55 / s.w, 0]); pass(P.blur, R.tmp, s, [0, softness * 0.55 / s.h]); if (view.menu) { pass(P.blur, s, R.tmp, [softness * 1.4 / s.w, 0]); pass(P.blur, R.tmp, s, [0, softness * 1.4 / s.h]); } for (const w of [1.6, 3.4]) { pass(P.blur, R.glow, R.tmp, [w * k / s.w, 0]); pass(P.blur, R.tmp, R.glow, [0, w * k / s.h]); }
    const f = P.final; gl.useProgram(f); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); bind(0, R.flat.t); bind(1, s.t); bind(2, R.glow.t); bind(5, R.flat.d); gl.uniform1i(f.u.uTex, 0); gl.uniform1i(f.u.uSoft, 1); gl.uniform1i(f.u.uGlow, 2); gl.uniform1i(f.u.uDepth, 5); gl.uniform4fv(f.u.uFrame, lens.frame); gl.uniform1f(f.u.uMenu, view.menu || 0); gl.drawArrays(gl.TRIANGLES, 0, 3); bind(5, null);
  }
  /** Screen position of a world point in CSS-like 0..1 units, with its distance. */
  function project(x, y, z) { const e = lens.eye, a = lens.angle, l = lens.proj, px = x - e[0], pz = z - e[1], dx = px * a[0] + pz * a[1], dz = -px * a[1] + pz * a[0], up = e[3] * y - e[2] * dz, d = l[2] - e[3] * dz - e[2] * y; return {x: 0.5 + (dx * a[2] - up * a[3]) * l[0] / d / 2, y: 0.5 - ((up * a[2] + dx * a[3]) * l[1] / d + l[3]) / 2, d}; }
  return {gl, render, resize, project, dyn, get size() { return [W, H]; }, stats: {vertices: street.vertices.length / 32, triangles: street.count / 3}};
}
