// Sounds from the football game plus a synthesised paddle "pop".
const SETS = {tap: ['tap', 'tap2', 'tap3'], bounce: ['bounce', 'bounce2', 'bounce3'], net: ['net', 'net2', 'net3'], smash: ['kick', 'kick2', 'kick3'], perfect: ['perfect', 'perfect2', 'perfect3'], select: ['select.wav'], goal: ['goal'], dash: ['dash'], post: ['post'], effort: ['effort.mp3', 'effort2.mp3', 'effort3.mp3', 'effort4.mp3'], cheer: ['woohoo.mp3', 'whoop.mp3', 'giggle.mp3'], sad: ['dismay.mp3', 'aha.mp3'], street: ['street', 'street2', 'street3']};
let ctx, out, buffers = {}, ambience, wanted = localStorage.pbMuted !== '1';
export const audio = {
  get on() { return wanted; },
  /** Browsers only allow sound after a tap or key press. */
  start() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createGain(); out.gain.value = wanted ? 0.9 : 0; out.connect(ctx.destination);
    for (const f of Object.values(SETS).flat()) fetch('assets/' + (f.includes('.') ? f : f + '.flac')).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => ctx.decodeAudioData(b, ok, no))).then(b => { buffers[f] = b; if (f === 'street') hum(); }).catch(() => {});
  },
  toggle() { wanted = !wanted; localStorage.pbMuted = wanted ? '0' : '1'; if (out) out.gain.setTargetAtTime(wanted ? 0.9 : 0, ctx.currentTime, 0.03); return wanted; },
  play(name, volume = 1, rate = 1, pan = 0) {
    if (!ctx || ctx.state !== 'running') return; const f = SETS[name], b = buffers[f[Math.random() * f.length | 0]]; if (!b) return;
    const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = volume; s.connect(g); if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(out); } else g.connect(out); s.start();
  },
  pop(power = 1, pan = 0) {                                          // hollow plastic ball on a hard paddle
    if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(1250 + 260 * power, t); o.frequency.exponentialRampToValueAtTime(760, t + 0.05); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34 * (0.5 + power * 0.5), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.085); o.connect(g); g.connect(out); o.start(t); o.stop(t + 0.1); this.play('tap', 0.5 + 0.4 * power, 1.35, pan);
  }
};
function hum() { if (ambience) return; ambience = ctx.createBufferSource(); ambience.buffer = buffers.street; ambience.loop = ambience.buffer.duration > 4; const g = ctx.createGain(); g.gain.value = 0.16; ambience.connect(g); g.connect(out); ambience.start(); }
