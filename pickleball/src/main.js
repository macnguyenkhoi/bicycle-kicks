// Pickleball Đường Phố: ties the match, picture, sound and controls together.
import * as S from './sim.js';
import {createScene} from './scene.js';
import {Crew, paddle, leafHat, playerPose} from './rig.js';
import {SEATS, MAT} from './street.js';
import {audio} from './audio.js';
import {input, touchPad} from './input.js';
import {menu, title, codePad, Hud} from './ui.js';
import {Online} from './net.js';
const {G, P, PLAYERS, PSIZE, EV, WHY} = S, KID = [0, 1, 4, 5], FANS = [2, 3, 6, 7], PADDLES = [[214, 66, 40], [240, 172, 44], [34, 104, 158], [44, 146, 104]], $ = id => document.getElementById(id);
const save = Object.assign({doubles: true, level: 0, view: 'back', night: false, seen: 0}, (() => { try { return JSON.parse(localStorage.pickleball); } catch {} })()), keep = () => { try { localStorage.pickleball = JSON.stringify(save); } catch {} };
const canvas = $('view'), crew = new Crew(), mix = (a, b, k) => a + (b - a) * k, at = (s, i, f) => s[PLAYERS + i * PSIZE + f];
document.body.classList.toggle('touch', input.isTouch);

let scene, hud, pad, game = null, screen = 'boot', time = 0, night = 0, seen = 0, heard = new Map(), quality = 1, view = {x: 0, z: 0, pitch: 0.25, yaw: 0, dist: 12.6, zoom: 2.2, shift: 0};
const shown = {ball: [0, -5, 0], men: [0, 1, 2, 3].map(() => [0, 0]), trail: [], puffs: [], bursts: []}, demo = {s: S.create({control: [2, 2, 2, 2], level: 1, seed: Date.now() | 0}), prev: null, demo: true, humans: []};

// --- starting and leaving matches ----------------------------------------------------------------------
const local = (control, more = {}) => ({s: S.create({control, seed: Date.now() | 0, level: save.level, ...more}), prev: null, humans: [0, 1, 2, 3].filter(i => control[i] === S.HUMAN), team: 0, ...more});
function play(g) { game = g; seen = g.s ? g.s[G.events] : 0; heard.clear(); screen = 'play'; menu.close(); shown.trail = []; shown.ended = false; input.clear(); hud.show(); hud.last = {}; if (pad) pad.hidden = !!g.two; const n = g.names || ['BẠN', g.practice ? 'MÁY TẬP' : 'MÁY']; hud.names(...(g.team === 1 ? [n[1], n[0]] : n)); hud.tip(''); snap(); }
function snap() { shown.fresh = true; }
const quick = () => play(local(save.doubles ? [1, 2, 2, 2] : [1, 0, 2, 0]));
const versus = () => play(Object.assign(local(save.doubles ? [1, 2, 1, 2] : [1, 0, 1, 0]), {two: true, names: ['NGƯỜI 1', 'NGƯỜI 2']}));
const train = () => play(Object.assign(local([1, 0, 2, 0], {practice: 1, level: 0}), {practice: true, lesson: 0, moved: 0}));
function leave() { game?.net?.quit(); game = null; hud.hide(); if (pad) pad.hidden = true; seen = demo.s[G.events]; mainMenu(); snap(); }

// --- menus --------------------------------------------------------------------------------------------------
const FORMAT = () => ({label: 'Thể thức', value: save.doubles, choices: [[true, 'Đôi'], [false, 'Đơn']], set: v => { save.doubles = v; keep(); }}), LEVEL = () => ({label: 'Máy', value: save.level, choices: [[0, 'Dễ'], [1, 'Vừa'], [2, 'Khó']], set: v => { save.level = v; keep(); }});
function mainMenu() {
  screen = 'menu'; menu.show('Pickleball đường phố', [{label: 'Chơi nhanh', note: 'đấu với máy', go: quick}, ...(input.isTouch ? [] : [{label: '2 người', note: 'chung một máy', go: () => controls(versus, true)}]), {label: 'Trực tuyến', note: 'đấu với bạn bè', go: onlineMenu}, {label: 'Luyện tập', note: 'học luật từng bước', go: train}, {html: '<hr>'}, FORMAT(), LEVEL(), {html: '<hr>'}, {label: 'Luật chơi', go: () => rules(mainMenu)}, {label: 'Phím điều khiển', go: () => controls(mainMenu)}], () => { menu.close(); screen = 'title'; opening(); });
}
function rules(done) {
  menu.show('Luật chơi', [{html: `<p class="left"><b>Giao bóng</b> chéo sân, từ sau vạch cuối, đánh từ dưới lên. Bóng phải rơi qua khỏi vạch bếp.</p><p class="left"><b>Hai lần nảy:</b> cú đỡ giao và cú kế tiếp đều phải chờ bóng nảy.</p><p class="left"><b>Khu bếp</b> (vùng cam sát lưới): không được đánh bóng khi bóng chưa nảy, kể cả bị đà kéo vào.</p><p class="left"><b>Điểm:</b> chỉ bên giao bóng được ghi. Tới 11, hơn 2 điểm là thắng.</p><p class="left"><b>Đánh đôi:</b> mỗi bên có 2 lượt giao, riêng đầu trận chỉ 1. Điểm đọc là: bên giao – bên đỡ – lượt giao, ví dụ 0–0–2.</p><p class="left"><b>Bóng chạm vạch</b> là trong sân, trừ vạch bếp khi giao.</p>`}, {label: 'Đã hiểu', go: done}], done);
}
function controls(done, two = false) {
  const k = t => `<kbd>${t}</kbd>`, row = (a, b) => `${a}<span>${b}</span>`, body = two ? `<p>Người 1 · đội xanh</p><div class="legend">${row(k('W A S D'), 'di chuyển, chỉnh hướng')}${row(k('F'), 'bỏ nhỏ')}${row(k('G'), 'đánh mạnh')}${row(k('H'), 'lốp')}${row(k('Shift trái'), 'chạy nhanh')}</div><p>Người 2 · đội cam</p><div class="legend">${row(k('← ↑ ↓ →'), 'di chuyển, chỉnh hướng')}${row(k('J'), 'bỏ nhỏ')}${row(k('K'), 'đánh mạnh')}${row(k('L'), 'lốp')}${row(k('Shift phải'), 'chạy nhanh')}</div>`
    : `<div class="legend">${input.isTouch ? row(k('Cần tròn'), 'di chuyển, đẩy hết cỡ để chạy') + row(k('ĐÁNH'), 'đánh mạnh, đập') + row(k('BỎ NHỎ'), 'thả nhẹ vào bếp') + row(k('LỐP'), 'đánh bổng qua đầu') : row(k('← ↑ ↓ →'), 'di chuyển, chỉnh hướng') + row(k('D'), 'đánh mạnh, đập') + row(k('S'), 'bỏ nhỏ vào bếp') + row(k('A'), 'lốp qua đầu') + row(k('Space'), 'chạy nhanh') + row(k('V'), 'đổi góc nhìn') + row(k('N'), 'ngày / đêm') + row(k('M'), 'âm thanh') + row(k('Esc'), 'tạm dừng')}</div><p class="left">Bấm nút <b>sớm</b>, nhân vật sẽ tự vung vợt đúng lúc. Giữ hướng khi đánh để chọn góc.</p><p class="left"><b>Giao bóng:</b> giữ nút đánh, thả khi vạch vào vùng xanh lá.</p>`;
  menu.show('Điều khiển', [{html: body}, {label: two ? 'Vào sân' : 'Đã hiểu', go: done}, ...(two ? [{label: 'Quay lại', go: mainMenu}] : [])], two ? mainMenu : done);
}
function pause() { if (!game || screen !== 'play') return; screen = 'pause'; input.clear(); const go = () => { menu.close(); screen = 'play'; input.clear(); }; menu.show(game.net ? 'Menu' : 'Tạm dừng', [{label: 'Chơi tiếp', go}, ...(game.net ? [] : [{label: 'Chơi lại từ đầu', go: again}]), {label: 'Luật chơi', go: () => rules(() => { screen = 'play'; pause(); })}, {label: 'Phím điều khiển', go: () => controls(() => { screen = 'play'; pause(); })}, {label: game.net ? 'Rời trận' : 'Về menu', go: leave}], go); }
function again() { game.practice ? train() : game.two ? versus() : quick(); }
function finished() {
  const s = game.s, w = s[G.won], a = s[G.score0], b = s[G.score1], left = s[G.why] === WHY.LEFT, head = game.two ? `Người ${w + 1} thắng` : w === game.team ? 'Chiến thắng!' : 'Thua rồi!';
  const net = game.net, text = `<p>${left ? 'Người kia đã rời trận.' : `Tỉ số <b>${game.team ? b : a} – ${game.team ? a : b}</b> sau ${s[G.rallies]} pha bóng.<br>Pha dài nhất: ${s[G.longest]} cú chạm.`}</p>`; screen = 'over';
  menu.show(head, [{html: text}, ...(left ? [] : [{label: 'Đấu lại', note: net ? 'chờ cả hai đồng ý' : '', go: () => { if (net) { net.rematch = 12; menu.close(); screen = 'play'; hud.tip('Đang chờ người kia đồng ý đấu lại…'); game.waiting = true; } else again(); }}]), {label: 'Về menu', go: leave}], leave);
}

// --- online ---------------------------------------------------------------------------------------------------
let typing = null;
function onlineMenu() { screen = 'menu'; typing = null; menu.show('Trực tuyến', [{label: 'Tạo phòng', note: 'gửi mã cho bạn', go: () => connect('create')}, {label: 'Nhập mã phòng', go: enterCode}, {label: 'Tìm đối thủ', note: 'ghép ngẫu nhiên', go: () => connect('quick')}, {html: '<hr>'}, FORMAT(), {html: `<p>Đánh đôi: mỗi người có một đồng đội máy.</p>`}, {label: 'Quay lại', go: mainMenu}], mainMenu); }
function enterCode(problem = '') { menu.show('Mã phòng', [{html: problem ? `<p class="warn">${problem}</p>` : '<p>Nhập 6 chữ cái bạn của bạn gửi</p>'}, {html: '', ready: d => { typing = codePad(d, code => { typing = null; connect('join', code); }); }}, {label: 'Quay lại', go: onlineMenu}], onlineMenu); }
const SAY = {room_not_found: 'Không có phòng nào mang mã này.', room_full: 'Phòng đã đủ người.', full: 'Phòng đã đủ người.', version: 'Hai máy đang chạy hai phiên bản khác nhau. Hãy tải lại trang.', replaced: 'Trận này đang mở ở một trang khác.', ended: 'Không có ai vào phòng.', gone: 'Trận đấu đã kết thúc.', rate_limited: 'Thử quá nhiều lần, chờ một phút nhé.', rooms_unavailable: 'Các phòng đang kín, thử lại sau.'};
function connect(how, code) {
  let g, dead = false; const cancel = () => { dead = true; net.quit(); onlineMenu(); }, waitCard = (head, html) => menu.show(head, [{html}, {label: 'Hủy', go: cancel}], cancel);
  const net = new Online({doubles: save.doubles}, (what, x) => {
    if (dead) return;
    if (what === 'code' && how === 'create' && !g) waitCard('Mã phòng', `<div class="code">${[...x].map(c => `<b>${c}</b>`).join('')}</div><p>Gửi mã này cho bạn của bạn.<br>Trận đấu tự bắt đầu khi bạn ấy vào.</p>`);
    else if (what === 'waiting') waitCard('Tìm đối thủ', `<p>Đang tìm người chơi ${save.doubles ? 'đánh đôi' : 'đánh đơn'}…</p>`);
    else if (what === 'start') { g = {net, s: null, humans: [x * 2], team: x, names: ['BẠN', 'ĐỐI THỦ']}; play(g); }
    else if (what === 'lost' && g) hud.tip('Mất kết nối, đang nối lại…'); else if (what === 'away' && g) hud.tip('Đối thủ mất kết nối, đang chờ…'); else if (what === 'back' && g) hud.tip('');
    else if (what === 'left' && !x && !g) { dead = true; net.quit(); problem('gone'); }
    else if (what === 'error') { dead = true; problem(x); }
  });
  const problem = c => { if (game?.net === net) { game = null; hud.hide(); if (pad) pad.hidden = true; } screen = 'menu'; const text = SAY[c] || 'Không nối được máy chủ phòng. Kiểm tra mạng rồi thử lại.'; if (how === 'join' && ['room_not_found', 'room_full', 'full'].includes(c)) return enterCode(text); menu.show('Trực tuyến', [{html: `<p class="warn">${text}</p>`}, {label: 'Quay lại', go: onlineMenu}], onlineMenu); };
  waitCard('Trực tuyến', '<p>Đang kết nối…</p>'); net[how](code).catch(e => { if (!dead) { dead = true; net.quit(); console.error(e); problem(e.code); } });
}

// --- practice ---------------------------------------------------------------------------------------------------
const tap = (key, name) => input.isTouch ? `<b>${name}</b>` : `<kbd>${key}</kbd>`;
const LESSONS = [
  {serve: 1, tip: () => `1/6 · Di chuyển sang hai bên bằng ${input.isTouch ? 'cần tròn' : '<kbd>←</kbd> <kbd>→</kbd>'}. Bạn đang đứng sau vạch cuối để giao bóng.`, done: g => g.moved > 1.6},
  {serve: 1, tip: () => `2/6 · Giữ ${tap('D', 'ĐÁNH')}, thả khi vạch vào vùng xanh lá. Bóng phải rơi vào ô chéo, qua khỏi vạch bếp.`, done: (g, e) => e.t === EV.BOUNCE && g.s[G.hits] === 1 && g.s[G.hitter] === 0 && g.s[G.phase] === S.RALLY},
  {serve: 2, tip: () => `3/6 · Đỡ giao: chờ bóng nảy một lần, bấm ${tap('D', 'ĐÁNH')} trước khi bóng tới.`, done: (g, e) => e.t === EV.HIT && e.a === 0 && g.s[G.phase] === S.RALLY},
  {serve: 2, tip: () => `4/6 · Sau khi đỡ giao, tiến lên sát vạch bếp rồi bấm ${tap('S', 'BỎ NHỎ')} để thả bóng vào khu bếp bên kia.`, done: (g, e) => e.t === EV.BOUNCE && g.s[G.hitter] === 0 && g.lastKind === S.SOFT && Math.abs(e.b) < 2.5 && e.b < 0},
  {serve: 2, tip: () => `5/6 · Vô-lê: đứng <b>ngoài</b> khu bếp, đánh khi bóng chưa nảy. Hai cú đầu mỗi pha thì vẫn phải chờ nảy.`, done: (g, e) => e.t === EV.HIT && e.a === 0 && (e.b & 1) && g.s[G.phase] === S.RALLY},
  {serve: 1, tip: () => `6/6 · Đối thủ áp sát lưới thì bấm ${tap('A', 'LỐP')} để đưa bóng qua đầu họ.`, done: (g, e) => e.t === EV.HIT && e.a === 0 && (e.b & ~3) === S.LOB && g.s[G.phase] === S.RALLY},
  {serve: 1, tip: () => `Xong bài! Cứ đánh tự do, hoặc mở menu để vào trận thật.`, done: () => false}
];
function teach(g, e) { const L = LESSONS[g.lesson]; if (e?.t === EV.HIT && e.a === 0) g.lastKind = e.b & ~3; if (L.done(g, e || {})) { g.lesson++; hud.shout('Tốt lắm!', '', false, 1200); audio.play('perfect', 0.6); } const want = LESSONS[g.lesson]; hud.tip(want.tip()); if (g.s[G.phase] === S.POINT) { g.s[G.practice] = want.serve; g.s[G.team] = want.serve - 1; g.s[G.server] = (want.serve - 1) * 2; } }

// --- what happened in the match -----------------------------------------------------------------------------------
const TEXT = {[WHY.NET]: ['Vào lưới!'], [WHY.OUT]: ['Bóng ngoài!'], [WHY.SERVE_BOX]: ['Giao lỗi!', 'Bóng phải rơi vào ô chéo, qua khỏi vạch bếp'], [WHY.KITCHEN]: ['Lỗi bếp!', 'Không đánh bóng bổng khi đứng trong bếp'], [WHY.TWO_BOUNCE]: ['Chưa nảy!', 'Hai cú đầu phải chờ bóng nảy'], [WHY.DOUBLE]: ['Nảy hai lần!'], [WHY.BODY]: ['Bóng chạm người!'], [WHY.WRONG]: ['Sai người đỡ!', 'Người đứng ô chéo mới được đỡ giao'], [WHY.TIME]: ['Quá 10 giây!', 'Phải giao bóng trong 10 giây'], [WHY.MOMENTUM]: ['Lỗi bếp!', 'Đà kéo vào bếp sau cú vô-lê']};
function hear(g, t, a, b, tick) {
  if (g.net) { const k = tick + ':' + t; if (heard.has(k)) return; heard.set(k, 1); if (heard.size > 400) heard.clear(); }
  const s = g.s, loud = g.demo ? 0 : 1, pan = shown.ball[0] / 6, d = Math.hypot(s[G.vx], s[G.vz]) / 16;
  if (t === EV.SERVE || t === EV.HIT) { const q = [at(s, a, P.cx), at(s, a, P.cy), at(s, a, P.cz)]; shown.bursts.push({p: q, t: time, big: t === EV.HIT && (b & 2) && (b & ~3) === S.DRIVE}); if (loud) { audio.pop(Math.min(1, 0.35 + d), pan); if (t === EV.HIT && (b & ~3) === S.DRIVE && d > 0.75) { audio.play('smash', 0.35, 1.3, pan); if (Math.random() < 0.3) audio.play('effort', 0.35, 1.1, pan); } } }
  if (t === EV.BOUNCE) { shown.puffs.push([a, b, time]); if (shown.puffs.length > 2) shown.puffs.shift(); if (loud) audio.play('bounce', 0.55, 1.5, pan); }
  if (!loud) return; if (g.practice) teach(g, {t, a, b});
  if (t === EV.NET) audio.play('net', 0.8); if (t === EV.CORD) audio.play('post', 0.25, 1.7);
  if ([EV.POINT, EV.SIDEOUT, EV.SECOND].includes(t)) {
    const [w, more] = TEXT[s[G.why]] || ['Hết pha!'], won = s[G.won], mine = g.team === won, team = g.two ? `NGƯỜI ${won + 1}` : mine ? 'BẠN' : (g.names || [0, 'MÁY'])[1], next = t === EV.POINT ? `+1 điểm cho ${team}` : t === EV.SECOND ? 'Đồng đội giao lượt 2' : g.two ? `Đổi giao: người ${s[G.team] + 1}` : s[G.team] === g.team ? 'Đổi giao: tới lượt bạn' : 'Đổi giao: đối thủ giao';
    hud.shout(w, g.practice ? more || '' : !mine && more && !g.two ? more : next, !mine && !g.two); audio.play(mine || g.two ? 'cheer' : 'sad', 0.55); if (t === EV.POINT) audio.play('goal', 0.35);
  }
  if (t === EV.OVER) { hud.tip(''); audio.play('perfect', 0.8); g.endAt = time + 1.6; } if (t === EV.START) { g.waiting = false; hud.tip(''); if (screen === 'over') { menu.close(); screen = 'play'; } hud.shout('Vào trận!', s[G.team] === g.team ? (g.two ? 'Người 1 giao trước' : 'Bạn giao trước') : g.two ? 'Người 2 giao trước' : 'Đối thủ giao trước', false, 1500); }
}

// --- one 60th of a second ----------------------------------------------------------------------------------------
const portrait = () => innerWidth < innerHeight, sideView = g => !portrait() && (g.two ? save.view2 !== 'back' : save.view === 'side'), quarter = g => sideView(g) ? 1 : g.team ? 2 : 0;
function tick(g) {
  const live = screen === 'play' || screen === 'over' || g.net, q = quarter(g);
  if (g.demo) { g.prev = g.s.slice(); S.step(g.s); if (g.s[G.phase] === S.OVER && g.s[G.timer] > 200) S.start(g.s); }
  else if (g.net) { let b = screen === 'play' ? input.turn(input.one(), q) : 0; if (g.net.rematch) { g.net.rematch--; b = S.SOFT; } const s = g.net.update(b); if (!s) return; if (!g.s) seen = s[G.events]; g.prev = g.s || s; g.s = s; if (g.s === g.prev) g.prev = s; }
  else if (live) { if (screen === 'over') return; g.prev = g.s.slice(); if (g.two) { const [a, b] = input.two(); S.setInput(g.s, 0, input.turn(a, q)); S.setInput(g.s, 2, input.turn(b, q)); } else S.setInput(g.s, 0, input.turn(input.one(), q)); if (g.s[G.phase] !== S.OVER) { const x = at(g.s, 0, P.x); S.step(g.s); if (g.practice) { g.moved += Math.abs(at(g.s, 0, P.x) - x); teach(g); } } else g.s[G.timer]++; }
  if (g.s[G.events] < seen) seen = Math.max(0, g.s[G.events] - S.RINGS); seen = S.eventsSince(g.s, seen, (...e) => hear(g, ...e.slice(0, 4)));
}

// --- picture --------------------------------------------------------------------------------------------------------
function camera(g, dt) {
  const b = shown.ball, up = portrait(), asp = innerWidth / innerHeight; let v;
  if (screen === 'title') v = up ? {x: 0.25, z: 2.6, yaw: -0.62, pitch: 0.19, dist: 7.4, zoom: 1.8, shift: -0.34} : {x: 1.55, z: 2.3, yaw: -0.62, pitch: 0.2, dist: 6.3, zoom: 2.25, shift: -0.2};
  else if (g.demo) v = up ? {x: 0, z: 0, yaw: 0, pitch: 0.36, dist: 19, zoom: Math.min(2.4, asp * 3.6), shift: 0} : {x: -1.2 + Math.sin(time * 0.1) * 0.4, z: 2.4, yaw: -0.42 + Math.sin(time * 0.07) * 0.08, pitch: 0.17, dist: 11, zoom: 2.15, shift: 0};
  else if (sideView(g)) v = {x: 0, z: b[2] * 0.12, yaw: -Math.PI / 2, pitch: 0.21, dist: 13.2, zoom: Math.min(2.5, asp * 1.42), shift: -0.27, cut: 4.3};
  else { const g1 = g.team ? -1 : 1, me = shown.men[(g.team || 0) * 2], x = (me[0] * 0.16 + b[0] * 0.10); v = up ? {x, z: 0.4 * g1, yaw: g.team ? Math.PI : 0, pitch: 0.43, dist: 20, zoom: Math.min(2.6, asp * 3.45), shift: input.isTouch ? 0.17 : 0.02} : {x, z: 1.2 * g1, yaw: g.team ? Math.PI : 0, pitch: 0.262, dist: 12.6, zoom: Math.min(2.2, asp * 1.62), shift: 0.02}; }
  const cut = v.cut ?? 1e3; const jump = shown.fresh || view.kind !== screen + sideView(g) + up || Math.abs(view.yaw - v.yaw) > 0.7; view.kind = screen === 'over' || screen === 'pause' ? view.kind : screen + sideView(g) + up; const k = jump ? 1 : 1 - Math.exp(-dt * 5); for (const n of ['x', 'z', 'yaw', 'pitch', 'dist', 'zoom', 'shift']) view[n] = mix(view[n], v[n], k); view.cut = cut; view.back = screen !== 'title' && (g.demo || !sideView(g)) ? (g.team ? -1 : 1) : 0;
}
function streak(m, a, b, w, c) { const f = [Math.sin(view.yaw), 0.3, -Math.cos(view.yaw)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], l = Math.hypot(...n) || 1, q = (p, e, r) => [p[0] + n[0] / l * e * r, p[1] + n[1] / l * e * r, p[2] + n[2] / l * e * r]; m.quad(q(a, -1, w[0]), q(b, -1, w[1]), q(b, 1, w[1]), q(a, 1, w[0]), c, MAT.PLAIN, undefined, 0, [0, 1, 0]); }
const JUMP = {hand: [0.36, 1.86, 0.40], off: [0.42, 1.62, -0.42], dir: [0.45, 0.86, 0.12], face: [1, -0.25, 0]};
function draw(g, alpha, dt) {
  const s = g.s, p = g.prev || s, B = shown.ball, k = shown.fresh || g.demo || !g.net ? 1 : 1 - Math.exp(-dt * 45), jump = Math.abs(s[G.bx] - p[G.bx]) + Math.abs(s[G.bz] - p[G.bz]) > 1.2, f = jump ? 1 : alpha;
  [G.bx, G.by, G.bz].forEach((q, i) => { B[i] = mix(B[i], mix(p[q], s[q], f), jump ? 1 : k); }); for (let i = 0; i < 4; i++) { const far = Math.abs(at(s, i, P.x) - at(p, i, P.x)) > 0.6; [P.x, P.z].forEach((q, j) => { shown.men[i][j] = mix(shown.men[i][j], far ? at(s, i, q) : mix(at(p, i, q), at(s, i, q), alpha), far || shown.fresh ? 1 : k); }); }
  camera(g, dt); shown.fresh = false; const m = scene.dyn, order = [], marks = new Float32Array(24), men = new Float32Array(32); m.reset();
  const titleOn = screen === 'title';
  for (let i = 0; i < 4; i++) { if (!at(s, i, P.on)) continue; const id = KID[i], [x, z] = shown.men[i]; let q = playerPose(s, i, B, x, z);
    if (titleOn) { if (i > 0) continue; const h = 0.62 + 0.05 * Math.sin(time * 1.7); q = {x: 0.1, z: 2.55, up: h, yaw: 0.55, vx: 0, vz: 0, squat: -0.02, lean: -0.12, twist: 0.35, lookAt: [1.0, 2.9, 3.2], ...JUMP, leap: 1}; }
    const o = crew.pose(id, q, time, dt); paddle(m, o.grip, o.paddle, o.normal, PADDLES[i]); order.push(id); men.set([o.x, o.z, titleOn ? 0.5 : 1, 0], id * 4); }
  FANS.forEach((id, i) => { const [x, z] = SEATS[i]; if (x > (titleOn ? 0 : view.cut ?? 1e3)) return; const won = s[G.phase] === S.POINT || s[G.phase] === S.OVER, clap = won ? Math.sin(time * 17 + i) * 0.07 : 0; crew.pose(id, {x, z, yaw: (x > 0 ? Math.PI : 0), sit: 1, lean: won ? 0.02 : 0.13, lookAt: titleOn ? [0, 2, 2.5] : B, hand: won ? [0.36, 1.05, 0.06 + clap] : [0.36, 0.70, 0.13], off: won ? [0.36, 1.05, -0.06 - clap] : [0.36, 0.70, -0.13]}, time, dt); order.push(id); men.set([x, z, 0.6, 0], id * 4); if (i === 0 || i === 3) leafHat(m, crew.joints, (id * 15 + 3) * 16); });
  // ball, its trail and the sparks of a hit
  const R = g.demo ? 0.06 : 0.068, ball = titleOn ? [0.92, 2.78, 3.02] : B; if (ball[1] > -1) m.ball(...ball, titleOn ? 0.075 : R, [255, 255, 255], MAT.BALL, 16); const T = shown.trail; if (titleOn) { for (let i = 0; i < 7; i++) { const a = i / 7, b = (i + 1) / 7, q = k => [0.92 - 0.75 * k, 2.78 - 0.5 * k * k, 3.02 + 0.1 * k]; streak(m, q(a), q(b), [0.075 * (1 - a), 0.075 * (1 - b)], [60, 235, 215, 190 * (1 - a) | 0]); } }
  else if (s[G.phase] !== S.PRESERVE) { if (!T.length || Math.hypot(T[0][0] - B[0], T[0][1] - B[1], T[0][2] - B[2]) > 0.05) T.unshift([...B]); while (T.length > 11) T.pop(); if (T.length > 1 && Math.hypot(T[0][0] - T[1][0], T[0][2] - T[1][2]) > 3) T.length = 1; const v = Math.hypot(s[G.vx], s[G.vz]), hot = v > 11; for (let i = 0; i + 1 < T.length; i++) { const a = 1 - i / T.length, b = 1 - (i + 1) / T.length; streak(m, T[i], T[i + 1], [R * 0.8 * a, R * 0.8 * b], [...(hot ? [255, 214, 90] : [255, 255, 235]), Math.min(200, 26 + v * 13) * a | 0]); } } else T.length = 0;
  shown.bursts = shown.bursts.filter(b => time - b.t < 0.2); if (!titleOn) for (const b of shown.bursts) { const e = (time - b.t) / 0.2, n = b.big ? 9 : 6, cy = Math.cos(view.yaw), sy = Math.sin(view.yaw); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.4, r0 = 0.08 + e * 0.22, r1 = r0 + (b.big ? 0.24 : 0.13) * (1 - e), c = Math.cos(a), q = Math.sin(a), at = r => [b.p[0] + cy * c * r, b.p[1] + q * r, b.p[2] + sy * c * r]; streak(m, at(r0), at(r1), [0.022 * (1 - e), 0.004], b.big ? [255, 226, 80, 235] : [255, 255, 255, 225]); } }
  // rings on the ground
  if (!g.demo) { g.humans.forEach((i, j) => marks.set([...shown.men[i], 0.42, j || (g.two && i) ? 3 : 1], j * 4)); const h = s[G.hitter], coming = h >= 0 && s[G.phase] === S.RALLY && s[G.bounces] === 0 && g.humans.some(i => i >> 1 !== h >> 1); if (coming) { const left = Math.max(0, s[G.landT] - s[G.tick]); marks.set([s[G.landX], s[G.landZ], 0.13 + left * 0.009, 4], 8); }
    const sv = s[G.server], c = at(s, sv, P.charge); if (s[G.phase] === S.PRESERVE && c > 0 && g.humans.includes(sv)) { const q = S.power(c), g1 = S.signOf(sv >> 1), side = at(s, sv, P.court) ? -g1 : g1; marks.set([-side * Math.max(0.35, Math.min(2.75, 1.55 - at(s, sv, P.aim) * side * 1.05)), -g1 * S.serveDepth(q), 0.24, 4], 12); } }
  shown.puffs.forEach(([x, z, t], i) => { const e = (time - t) / 0.28; if (e < 1 && !titleOn) marks.set([x, z, 0.06 + e * 0.26, 2], 16 + i * 4); });
  view.time = time; night = mix(night, save.night || titleOn ? 1 : 0, titleOn ? 1 : 1 - Math.exp(-dt * 5)); if (Math.abs(night - (save.night ? 1 : 0)) < 0.004) night = save.night || titleOn ? 1 : 0; view.night = night; view.menu = 0; view.highlight = -1; view.cheer = mix(view.cheer || 0, titleOn ? 0.4 : s[G.phase] === S.POINT || s[G.phase] === S.OVER ? 1 : 0, 1 - Math.exp(-dt * 4));
  scene.render(view, crew.joints, order, marks, men, new Float32Array([...ball, titleOn ? 0.075 : R])); if (!g.demo) paint(g);
}
function paint(g) {
  const s = g.s, on = screen === 'play'; hud.tipBox.classList.toggle('off', !on); const t = s[G.team], w = s[G.phase]; hud.options(sideView(g) ? 'Ngang' : 'Sau lưng', save.night, audio.on); hud.bar.firstChild.hidden = portrait();
  const sv = s[G.server], call = g.practice ? `Bài ${Math.min(6, g.lesson + 1)}` : g.s[G.doubles] ? `${s[G.score0 + t]} – ${s[G.score1 - t]} – ${s[G.number]}` : `${s[G.score0 + t]} – ${s[G.score1 - t]}`; hud.points(s[G.score0], s[G.score1], t, call, g.practice ? 'luyện tập' : g.two ? `người ${t + 1} giao` : sv >> 1 !== g.team ? 'đối thủ giao' : g.humans.includes(sv) ? 'bạn giao' : 'đồng đội giao');
  const head = i => { const q = crew.kid[KID[i]].head; return scene.project(q[0], q[1] + 0.62, q[2]); }, mine = g.humans.includes(sv), c = at(s, sv, P.charge);
  hud.charge(on && w === S.PRESERVE && mine && c > 0 ? S.power(c) : null, head(sv)); hud.say(on && w === S.PRESERVE && s[G.timer] > 24 && s[G.timer] < 100 && !g.practice ? call : '', head(sv));
  g.humans.forEach((i, j) => { const h = s[G.hitter], foe = h >= 0 && h >> 1 !== i >> 1; let text = ''; if (on && w === S.RALLY && foe && s[G.bounces] === 0) { if (s[G.hits] <= 2 && (s[G.hits] === 2 || !s[G.doubles] || at(s, i, P.court) === at(s, sv, P.court))) text = 'Chờ nảy!'; else if (s[G.hits] > 2 && Math.abs(at(s, i, P.z)) <= S.COURT.kitchen + 0.02) text = 'Trong bếp!'; } hud.tag(j, text, head(i)); }); for (let j = g.humans.length; j < 2; j++) hud.tag(j, '');
  if (on && !g.practice && !g.waiting && !g.net?.closed) { if (w === S.PRESERVE && mine && save.seen < 4 && !g.two) { hud.tip(`Giữ ${tap('D', 'ĐÁNH')} rồi thả khi vạch vào vùng xanh lá để giao bóng`); g.told = true; } else if (g.told) { hud.tip(''); g.told = false; save.seen++; keep(); } }
  if (g.endAt && time > g.endAt && (screen === 'play' || screen === 'pause')) { g.endAt = 0; finished(); }
}

// --- loop -------------------------------------------------------------------------------------------------------------
let last = 0, acc = 0, slow = 0, frames = 0, spent = 0;
function size() { const cap = input.isTouch ? 1.75 : 2, d = Math.min(cap, devicePixelRatio || 1) * quality, most = 2600 / Math.max(innerWidth, innerHeight), r = Math.min(d, Math.max(1, most)); scene.resize(Math.max(2, Math.round(innerWidth * r)), Math.max(2, Math.round(innerHeight * r))); }
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(0.25, (now - last) / 1000 || 0.016); last = now; time += Math.min(dt, 0.1); const g = game?.s ? game : game?.net ? game : demo; acc += dt; let n = 0; while (acc >= S.DT && n < 15) { acc -= S.DT; n++; tick(g); } if (n === 15) acc = 0;
  if (dt > 0.026) slow++; if (++frames >= 90) { spent = slow / frames; if (spent > 0.55 && quality > 0.5 && !document.hidden) quality = Math.max(0.5, quality * 0.85); frames = slow = 0; }              // lower the resolution on slow machines
  size(); const show = g.s ? g : demo; draw(show, Math.min(1, acc / S.DT), Math.min(dt, 0.05));
}
function opening() { const t = title(() => { audio.start(); audio.play('select', 0.7); t.remove(); snap(); mainMenu(); }); opening.box = t; screen = 'title'; snap(); }
const act = {view() { if (!game) return; const k = game.two ? 'view2' : 'view'; save[k] = sideView(game) ? 'back' : 'side'; keep(); snap(); }, night() { save.night = !save.night; keep(); }, sound() { audio.start(); audio.toggle(); }, menu: pause};
addEventListener('keydown', e => {
  audio.start(); if (screen === 'title') { if (['Enter', 'Space', 'NumpadEnter'].includes(e.code) && !e.repeat) opening.box.click(); return; } if (typing && screen === 'menu' && typing.key(e)) return; if (menu.key(e)) return; if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyN') act.night(); else if (e.code === 'KeyM') act.sound(); else if (screen === 'play') { if (e.code === 'KeyV') act.view(); else if (e.code === 'Escape' || e.code === 'KeyP') pause(); }
});
addEventListener('pointerdown', () => audio.start(), {capture: true}); addEventListener('pointerup', () => audio.start(), {capture: true});
document.addEventListener('visibilitychange', () => { if (document.hidden && game && !game.net) pause(); }); addEventListener('pagehide', () => game?.net?.quit()); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); setTimeout(() => location.reload(), 400); }); document.addEventListener('gesturestart', e => e.preventDefault());

(async () => {
  try {
    await Promise.all(['Bangers', 'Barlow', 'Hand'].map(f => document.fonts.load(`30px ${f}`, 'Ạỗợ'))); scene = await createScene(canvas, {fonts: {big: 'Bangers', text: 'Barlow', hand: 'Hand'}, low: input.isTouch}); hud = new Hud(act); if (input.isTouch) { pad = touchPad($('ui')); pad.hidden = true; }
    opening(); requestAnimationFrame(frame); $('boot').classList.add('done'); setTimeout(() => $('boot').remove(), 700); window.pickleball = {S, get game() { return game; }, get screen() { return screen; }, get speed() { return {quality, slow: spent}; }, get size() { return scene.size; }, save};
  } catch (e) { console.error(e); $('boot').innerHTML = `<b>PICKLEBALL</b><p>${e.message === 'webgl2' ? 'Trình duyệt này không hỗ trợ WebGL2. Hãy cập nhật hoặc dùng Chrome, Edge, Firefox, Safari bản mới.' : 'Không tải được game. Hãy tải lại trang.'}</p>`; }
})();
