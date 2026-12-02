import { portal } from '../platform.js';
// 熬到六点 —— 画面（Phaser 版）
// 每帧按当前状态把整屏重画一遍（见 engine/painter.js）。坐标：x 在 750 宽的内容列里，y 是屏幕坐标。
import { CONFIG as C, LEVELS, ACTIVITIES, VIDEOS, FUTURE_DAYS } from '../logic/config.js';
import { Game } from '../logic/game.js';
import { dayRecords, bestTotal } from '../logic/records.js';
import M from '../assets-manifest.json';
import { BASE_W as W, playLayout, blockTop, bgFit } from '../engine/layout.js';

export const COL = {
  bg: '#F4E5D1', ink: '#473A35', sub: '#705D54', faint: '#796D62', line: '#B8A18C',
  teal: '#497461', coral: '#A85436', amber: '#A46124', blue: '#455974', purple: '#796780',
  panel: '#FFF5E7', outline: '#473A35',
};

const OFFICE_MAP = portal === 'wechat' ? 'assets/office-map.jpg' : 'assets/office-map.webp';

// 所有要加载的图（键就是路径）
export function allImagePaths() {
  const out = [OFFICE_MAP];
  ['b1', 'b1_hand', 'b2', 'b2_open', 'b3', 'b4', 'b4_open', 'b4_face', 'e1', 'e2', 'e3', 'e4', 'e7', 's3']
    .forEach(k => M[k] && out.push(M[k].src));
  (M.videos || []).forEach(s => out.push(s));
  (M.games || []).forEach(s => out.push(s));
  Object.keys(M.sprites || {}).forEach(n => M.sprites[n].forEach(s => out.push(s.src)));
  if (M.b3) Object.keys(M.b3.patches).forEach(k => out.push(M.b3.patches[k].src));
  return out;
}

// ---------- 背景铺满画面 ----------
// 原布局（画面 750×860、背景缩放 S0）里的坐标换算成背景图坐标，画面变高时人物跟着背景走
const S0 = 750 / 1094;
const imgPos = p => [p[0] / S0, (p[1] - 150) / S0, p[2] / S0];
// 每张背景左右裁切时保住的重点：0 靠左 · 0.5 居中。看身后要保住左边小王的脸和右边的后门
const FOCUS = { b1: 0.5, b1_hand: 0.5, b2: 0.5, b2_open: 0.5, b3: 0.45, b4: 0.25, b4_open: 0.25, b4_face: 0.25 };
function fitOf(key, view) { return bgFit(M[key], view, FOCUS[key] == null ? 0.5 : FOCUS[key]); }
function drawBg(P, key, f, view, offY) {
  return P.imageSub(M[key].src, f.sx, 0, f.visW, M[key].h, view.x, view.y + (offY || 0), view.w, view.h);
}
function missing(P, r, label) {
  P.box(r.x, r.y, r.w, r.h, 0, '#D8D2C4');
  P.text(label, r.x + r.w / 2, r.y + r.h / 2, 24, COL.sub, 'center', true);
}
// 按脚底位置画角色：(cx, feet) 是脚底中点，h 是站直时的身高
function drawSprite(P, name, i, cx, feet, h) {
  const meta = M.sprites[name] && M.sprites[name][i];
  if (!meta) return false;
  const dh = h * meta.rel, dw = dh * meta.w / meta.h;
  return P.image(meta.src, cx - dw / 2, feet - dh, dw, dh);
}
// 图按"盖满"方式画进矩形，多出的部分居中裁掉
function drawImgCover(P, src, r) {
  const sz = P.texSize(src);
  if (!sz) return false;
  const iw = sz.w, ih = sz.h;
  const s = Math.max(r.w / iw, r.h / ih);
  const sw = r.w / s, sh = r.h / s;
  return P.imageSub(src, (iw - sw) / 2, (ih - sh) / 2, sw, sh, r.x, r.y, r.w, r.h);
}

// ---------- 小工具 ----------
function pulse(time, speed) { return 0.5 + 0.5 * Math.sin(time * (speed || 6)); }
function fullRect(P, d, color) {
  const tx = P.tx, ty = P.ty;
  P.translate(0, 0); P.rect(0, 0, d.W, d.H, color); P.translate(tx, ty);
}
function button(P, app, id, r, label, opts) {
  opts = opts || {};
  const pressed = app && app.pressedId === id;
  const radius = opts.radius || 18;
  P.box(r.x, r.y + 5, r.w, r.h, radius, COL.outline);
  P.box(r.x, r.y + (pressed ? 3 : 0), r.w, r.h, radius, opts.fill || COL.ink, opts.stroke || COL.outline, opts.lw || 3);
  const size = opts.size || 34;
  const width = Math.max(...label.split('\n').map(line => P.measure(line, size, true)));
  const fit = Math.min(size, Math.floor(size * (r.w - 24) / Math.max(width, 1)));
  P.lines(label, r.x + r.w / 2, r.y + r.h / 2 + (pressed ? 3 : 0), fit, opts.color || '#FFFFFF', 'center', true);
  if (app) app.buttons.push({ id, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
}
function pill(P, str, cx, cy, px, color, bg, border) {
  const w = P.measure(str, px, true) + 40;
  P.box(cx - w / 2, cy - (px + 22) / 2, w, px + 22, (px + 22) / 2, bg, border, border ? 2 : 0);
  P.text(str, cx, cy, px, color, 'center', true);
}

// ---------- 布局（每帧按屏幕算） ----------
export function layoutFor(d, lv) {
  const L = playLayout(d, lv);
  L.phone = screenRect(L.view);
  return L;
}

// ---------- 手机画面（B1 + B1-手 + P1/P2） ----------
function screenRect(view) {
  const f = fitOf('b1_hand', view), sc = M.b1_hand.screen;
  return { x: f.x(sc.x), y: f.y(sc.y), w: sc.w * f.s, h: sc.h * f.s };
}

function drawPhone(P, g, view, off, withBg) {
  const f = fitOf('b1', view);
  if (withBg && !drawBg(P, 'b1', f, view)) missing(P, view, 'B1');
  const r = screenRect(view);
  r.y += off;
  drawScreenContent(P, g, r);
  // 手和手机壳盖在屏幕内容上：拇指压住屏幕边，屏幕圆角外面是手机壳
  drawBg(P, 'b1_hand', fitOf('b1_hand', view), view, off);
}

function freshPill(P, r, text, on, fresh) {
  const pw = Math.min(250, r.w - 30), px = r.x + (r.w - pw) / 2, py = r.y + r.h - 72;
  P.box(px, py, pw, 54, 14, 'rgba(40,35,32,0.75)');
  P.text(text, r.x + r.w / 2, fresh != null ? py + 22 : py + 27, 22, on ? '#FFFFFF' : '#FCD9A8', 'center', true);
  if (fresh > 0) P.box(px + 12, py + 41, (pw - 24) * fresh, 6, 3, COL.teal);
}

function drawScreenContent(P, g, r) {
  if (g.act.input === 'hold') {
    // 打小游戏：按住时三个小游戏轮流显示，松手就暗下来
    const idx = g.holding ? Math.floor(g.t / 2) : g.contentIndex;
    const src = M.games && M.games[idx % M.games.length];
    if (!src || !drawImgCover(P, src, r)) missing(P, r, 'P2');
    if (!g.holding) P.rect(r.x, r.y, r.w, r.h, 'rgba(0,0,0,0.45)');
    freshPill(P, r, g.holding ? '+' + g.act.freshRate.toFixed(1) + ' / 秒' : '按住屏幕玩', g.holding, null);
  } else {
    const fresh = Math.max(0, g.act.freshTime - (g.t - g.lastInput)) / g.act.freshTime;
    if (g.act.id === 'video') {
      const src = M.videos && M.videos[g.contentIndex % M.videos.length];
      if (!src || !drawImgCover(P, src, r)) {
        const v = VIDEOS[g.contentIndex % VIDEOS.length];
        P.rect(r.x, r.y, r.w, r.h, v.color);
        P.lines(v.title, r.x + r.w / 2, r.y + r.h * 0.45, 30, COL.ink, 'center', true);
      }
    } else {
      P.rect(r.x, r.y, r.w, r.h, '#FBF7EE');
      P.text('第 ' + g.page + ' 页', r.x + r.w / 2, r.y + 40, 22, COL.sub, 'center', true);
      const n = Math.floor((r.h - 150) / 30);
      for (let i = 0; i < n; i++) {
        const lw = (r.w - 50) * (0.55 + 0.45 * Math.abs(Math.sin((g.page * 13 + i) * 1.7)));
        P.rect(r.x + 25, r.y + 75 + i * 30, lw, 10, '#D8D0BE');
      }
    }
    freshPill(P, r, fresh > 0 ? '+' + g.act.freshRate.toFixed(1) + ' / 秒' : (g.act.id === 'video' ? '看完了 · 上滑' : '看完了 · 点击翻页'), fresh > 0, fresh);
  }
  drawReflection(P, g, r);
}

// HR 走到身后时，手机屏幕上映出一个模糊的人影（屏幕反光）
function drawReflection(P, g, r) {
  const lvl = Game.reflectLevel(g);
  if (lvl <= 0) return;
  const c = 'rgba(20,22,30,' + lvl + ')';
  const cx = r.x + r.w * 0.62, cy = r.y + r.h * 0.3;
  P.ellipse(cx, cy, r.w * 0.17, r.w * 0.2, c);
  shoulderCap(P, cx, cy + r.w * 0.55, r.w * 0.4, r.w * 0.33, cy + r.w * 0.55, c);
  P.poly([[r.x + r.w * 0.15, r.y], [r.x + r.w * 0.35, r.y], [r.x + r.w * 0.05, r.y + r.h * 0.6], [r.x - r.w * 0.15, r.y + r.h * 0.6]],
    'rgba(255,255,255,' + (lvl * 0.5) + ')');
}

// 椭圆在 yMax 以上的部分（肩膀的上半截），用多边形画
function shoulderCap(P, cx, cy, rx, ry, yMax, color) {
  const pts = [];
  for (let i = 0; i <= 40; i++) {
    const a = Math.PI + Math.PI * i / 40;
    const x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a);
    if (y <= yMax) pts.push([x, y]);
  }
  if (pts.length < 3) return;
  const yEnd = Math.min(yMax, cy);
  const w = rx * Math.sqrt(Math.max(0, 1 - Math.pow((yEnd - cy) / ry, 2)));
  pts.unshift([cx - w, yEnd]); pts.push([cx + w, yEnd]);
  P.poly(pts, color);
}

// ---------- 工作画面（通用表格），只生成一次贴图 ----------
const SHEET = (function () {
  let a = 20261201; const rnd = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const rows = [];
  for (let r = 0; r < 40; r++) { const row = []; for (let c = 0; c < 6; c++) row.push(Math.round(rnd() * 99999) / 10); rows.push(row); }
  return rows;
})();

export function sheetTexture(scene, w, h, res) {
  const key = 'sheet-' + Math.round(w) + 'x' + Math.round(h) + '@' + res.toFixed(2);
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, Math.round(w * res), Math.round(h * res));
  const ctx = t.getContext();
  ctx.scale(res, res);
  const font = (px, b) => (b ? '600 ' : '400 ') + px + 'px "PingFang SC","Microsoft YaHei",sans-serif';
  ctx.fillStyle = '#4A4E57'; ctx.fillRect(0, 0, w, h);
  const ix = 20, iy = 20, iw = w - 40, ih = h - 40;
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(ix, iy, iw, ih);
  ctx.fillStyle = '#EEF1F4'; ctx.fillRect(ix, iy, iw, 56);
  ctx.fillStyle = '#D6DBE1';
  for (let i = 0; i < 7; i++) ctx.fillRect(ix + 16 + i * 54, iy + 14, 40, 28);
  const top = iy + 56, rowH = 40, colW = (iw - 56) / 6;
  ctx.fillStyle = '#F3F4F6'; ctx.fillRect(ix, top, iw, rowH); ctx.fillRect(ix, top, 56, ih - 56);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = COL.sub; ctx.font = font(20); ctx.textAlign = 'center';
  'ABCDEF'.split('').forEach((ch, c) => ctx.fillText(ch, ix + 56 + colW * c + colW / 2, top + rowH / 2));
  const nRows = Math.floor((ih - 56 - rowH - 44) / rowH);
  for (let r = 0; r < nRows; r++) {
    const ry = top + rowH * (r + 1);
    ctx.fillStyle = COL.sub; ctx.font = font(18); ctx.textAlign = 'center';
    ctx.fillText(String(r + 1), ix + 28, ry + rowH / 2);
    ctx.fillStyle = '#374151'; ctx.font = font(19); ctx.textAlign = 'right';
    for (let c = 0; c < 6; c++) ctx.fillText(SHEET[r % SHEET.length][c].toFixed(1), ix + 56 + colW * (c + 1) - 10, ry + rowH / 2);
  }
  ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
  for (let r = 0; r <= nRows + 1; r++) { ctx.beginPath(); ctx.moveTo(ix, top + r * rowH); ctx.lineTo(ix + iw, top + r * rowH); ctx.stroke(); }
  for (let c = 0; c <= 6; c++) { ctx.beginPath(); ctx.moveTo(ix + 56 + c * colW, top); ctx.lineTo(ix + 56 + c * colW, top + (nRows + 1) * rowH); ctx.stroke(); }
  ctx.strokeStyle = COL.teal; ctx.lineWidth = 3;
  ctx.strokeRect(ix + 56 + colW * 2, top + rowH * 5, colW, rowH);
  ctx.fillStyle = '#F3F4F6'; ctx.fillRect(ix, iy + ih - 44, iw, 44);
  ctx.fillStyle = '#FFFFFF'; ctx.fillRect(ix + 70, iy + ih - 40, 90, 36);
  ctx.strokeStyle = '#D1D5DB'; ctx.lineWidth = 1; ctx.strokeRect(ix + 70, iy + ih - 40, 90, 36);
  ctx.textAlign = 'center'; ctx.font = font(18);
  ctx.fillStyle = COL.ink; ctx.fillText('表1', ix + 115, iy + ih - 22);
  ctx.fillStyle = COL.sub; ctx.fillText('表2', ix + 205, iy + ih - 22);
  t.refresh();
  return key;
}

// ---------- 看前方（B2） ----------
// 站位：[脚底 x, 脚底 y, 站直身高]，写的是原布局（画面 750×860）里的值，下面换算成背景图坐标
const ARTPOS = {
  boss: { 1: [277, 628, 200], 2: [335, 700, 320], 3: [300, 860, 540], 4: [375, 1190, 900] },
  cleaner: { 1: [481, 628, 200], 2: [425, 700, 320], 3: [470, 860, 540] },
  juan: { near: [385, 860, 540], far: [380, 700, 320], door: [277, 628, 200] },
};
const ARTPOS_IMG = {};
Object.keys(ARTPOS).forEach(k => { ARTPOS_IMG[k] = {}; Object.keys(ARTPOS[k]).forEach(n => { ARTPOS_IMG[k][n] = imgPos(ARTPOS[k][n]); }); });

function artPose(w) {
  if (w.kind === 'boss') return w.phase === 'return' ? 4 : w.node === 4 ? 2 : w.node === 1 ? 1 : 0;
  return w.phase === 'return' ? 3 : w.node === 3 ? 1 : 0;
}

function drawFront(P, g, view) {
  const f = fitOf('b2', view);
  if (!drawBg(P, 'b2', f, view)) { missing(P, view, 'B2 看前方'); return; }
  // 只把开门图里门的那一块贴上来，拼出只开左门 / 只开右门 / 都开
  const patch = r => P.imageSub(M.b2_open.src, r.x, r.y, r.w, r.h, f.x(r.x), f.y(r.y), r.w * f.s, r.h * f.s);
  if (g.boss.node >= 1 || Game.juanNode(g.juan) === 'door') patch(M.b2.doorL);
  if (g.cleaner && g.cleaner.node >= 1) patch(M.b2.doorR);

  const list = [];
  for (const w of g.walkers) {
    const p = w.node > 0 && ARTPOS_IMG[w.kind] && ARTPOS_IMG[w.kind][w.node];
    if (p) list.push({ kind: w.kind, p, pose: artPose(w) });
  }
  const jn = Game.juanNode(g.juan);
  if (jn) list.push({ kind: 'juan', p: ARTPOS_IMG.juan[jn], pose: 1 }); // 卷王去告状：背影
  list.sort((a, b) => a.p[1] - b.p[1]).forEach(it => {
    drawSprite(P, it.kind, it.pose, f.x(it.p[0]), f.y(it.p[1]), it.p[2] * f.s);
  });
  // 显示器那一条重新盖上：站到桌前的人，下半身在显示器后面
  const my = M.b2.monitorTop;
  P.imageSub(M.b2.src, f.sx, my, f.visW, M.b2.h - my, view.x, f.y(my), view.w, (M.b2.h - my) * f.s);
}

// ---------- 看旁边（B3）：底图 + 只换卷王那一块 ----------
function drawSide(P, g, view) {
  const f = fitOf('b3', view);
  if (!drawBg(P, 'b3', f, view)) { missing(P, view, 'B3 看旁边'); return; }
  const j = g.juan;
  let state = null, label = '专心工作';
  if (!j || j.state !== 'seat') { state = 'empty'; label = '同事去请老板了！'; }
  else if (j.s >= C.COUGH_AT) { state = 'phone'; label = '想去请老板'; }
  else if (j.s >= C.SIDE_LOOK_AT) { state = 'look'; label = '想找你聊聊'; }
  const p = state && M.b3.patches[state];
  if (p) P.image(p.src, f.x(p.x), f.y(p.y), p.w * f.s, p.h * f.s);
  // 状态标签和怀疑条放在隔板上
  const top = f.y(M.b3.partitionTop);
  pill(P, label, 375, top + 35, 28, COL.ink, COL.panel, COL.outline);
  if (j && j.state === 'seat') {
    P.text('聊天劲头', 40, top + 92, 22, '#FFFFFF', 'left', true);
    P.box(150, top + 80, 560, 24, 12, 'rgba(255,255,255,0.6)');
    if (j.s > 0) P.box(150, top + 80, Math.max(24, 560 * j.s / 100), 24, 12, j.s >= C.COUGH_AT ? COL.coral : COL.amber);
  }
}

// ---------- 看身后（B4）：手机前置摄像头 ----------
const BACKPOS = { 1: [504, 655, 205], 2: [520, 745, 340], 3: [548, 872, 540], 4: [500, 1030, 760] };
const BACKPOS_IMG = {};
Object.keys(BACKPOS).forEach(n => { BACKPOS_IMG[n] = imgPos(BACKPOS[n]); });
function hrPose(w) { return w.phase === 'return' ? 3 : w.node === 4 ? 2 : w.node === 1 ? 0 : 1; }

function drawBack(P, g, view) {
  const f = fitOf('b4', view);
  if (!drawBg(P, 'b4', f, view)) { missing(P, view, 'B4 看身后'); return; }
  const d = M.b4.door;
  if (g.hr && g.hr.node >= 1) P.imageSub(M.b4_open.src, d.x, d.y, d.w, d.h, f.x(d.x), f.y(d.y), d.w * f.s, d.h * f.s);
  const w = g.hr;
  if (w && w.node > 0) {
    const p = BACKPOS_IMG[w.node];
    drawSprite(P, 'hr', hrPose(w), f.x(p[0]), f.y(p[1]), p[2] * f.s);
  }
  drawBg(P, 'b4_face', fitOf('b4_face', view), view); // 小王的脸在最前面，挡住身后的 HR
  // 前置摄像头取景框：四角压暗 + 圆角边框
  P.image('vignette', view.x, view.y, view.w, view.h);
  P.box(view.x + 14, view.y + 14, view.w - 28, view.h - 28, 36, null, 'rgba(255,255,255,0.7)', 3);
  P.circle(52, view.y + 50, 9, '#E24B4A');
  P.text('前置摄像头', 70, view.y + 51, 20, '#FFFFFF', 'left', true);
}

// ---------- 周边预兆 ----------
// 桌面上的人影（像定调效果图那样投在 B1 桌面上），坐标写在原布局里再换算
const DESK_SHADOW = { head: [547, 175, 125, 140], neck: [457, 277, 181], shoulder: [547, 446, 372, 204] };
function drawDeskShadow(P, view, lvl) {
  const f = fitOf('b1', view);
  const deskBottom = f.y(M.b1.deskBottom);
  const sh = DESK_SHADOW;
  [[1.12, 0.35], [1.05, 0.35], [1, 0.45]].forEach(([k, a]) => {
    const c = 'rgba(70,40,15,' + (lvl * a * 1.6) + ')';
    P.ellipse(f.x(sh.head[0]), f.y(sh.head[1]), sh.head[2] * f.s * k, sh.head[3] * f.s * k, c);
    const nw = sh.neck[2] * f.s * k;
    P.rect(f.x(sh.head[0]) - nw / 2, f.y(sh.neck[1]), nw, deskBottom - f.y(sh.neck[1]), c);
    shoulderCap(P, f.x(sh.shoulder[0]), f.y(sh.shoulder[1]), sh.shoulder[2] * f.s * k, sh.shoulder[3] * f.s * k, deskBottom, c);
  });
}

function drawPeripheral(P, g, view, onDesk) {
  const lvl = Game.shadowLevel(g);
  if (lvl > 0 && onDesk) drawDeskShadow(P, view, lvl);
  else if (lvl > 0) {
    // 工作画面：人影投在表格上沿
    P.setAlpha(lvl);
    P.image('grad-v', view.x, view.y, view.w, 320);
    P.setAlpha(1);
    const c = 'rgba(20,22,30,' + Math.min(0.85, lvl * 1.3) + ')';
    P.circle(375, view.y + 40, 62, c);
    shoulderCap(P, 375, view.y + 150, 190, 60, view.y + 150, c);
  }
  if (Game.coughing(g)) {
    const y = view.y + 320;
    P.box(576, y, 150, 84, 22, COL.panel, COL.outline, 3);
    P.poly([[700, y + 78], [740, y + 120], [680, y + 82]], '#FFFFFF');
    P.text('咳！', 651, y + 42, 40, COL.coral, 'center', true);
  }
}

// ---------- 小地图（开场、复盘） ----------
const MAPBOX = {
  office: [20, 20, 180, 80, '老板办公室'],
  far: [235, 20, 180, 80, '走廊（远）'],
  pantry: [450, 20, 180, 80, '茶水间'],
  near: [235, 160, 180, 80, '走廊（近）'],
  desk: [235, 300, 180, 80, '你的工位'],
  juan: [450, 300, 180, 80, '同事'],
  back: [20, 300, 180, 80, '后门'],
};
const MAPTOK = {
  boss: { 0: [110, 74], 1: [196, 74], 2: [290, 74], 3: [290, 214], 4: [290, 354] },
  cleaner: { 0: [540, 74], 1: [454, 74], 2: [360, 74], 3: [360, 214] },
  juan: { seat: [540, 354], near: [325, 214], far: [325, 74], door: [196, 46], away: [60, 74] },
  hr: { 0: [110, 354], 1: [192, 354], 2: [218, 354], 3: [252, 370], 4: [262, 336] },
  you: [370, 354],
};
const ROUTES = {
  boss: [[200, 60, 235, 60], [325, 100, 325, 160], [325, 240, 325, 300]],
  cleaner: [[450, 60, 415, 60], [325, 100, 325, 160]],
  juan: [[450, 330, 415, 220], [325, 160, 325, 100], [235, 60, 200, 60]],
  hr: [[200, 340, 235, 340]],
};

// d: { lv, boss:{node}, cleaner, hr, juan:{state,t,walk} }
function drawMap(P, ox, oy, sc, d, highlight) {
  const X = x => ox + x * sc, Y = y => oy + y * sc;
  P.box(ox, oy, 650 * sc, 400 * sc, 20 * sc, '#FFFFFF', COL.line, 2);
  const has = { office: 1, far: 1, near: 1, desk: 1, pantry: !!d.lv.cleaner, juan: !!d.lv.juan, back: !!d.lv.hr };
  Object.keys(MAPBOX).forEach(k => {
    if (!has[k]) return;
    const b = MAPBOX[k];
    const hot = k === 'desk' ? '#E1F5EE' : (k === 'office' || k === 'juan' || k === 'back') ? '#FAECE7' : '#F1EFE8';
    P.box(X(b[0]), Y(b[1]), b[2] * sc, b[3] * sc, 12 * sc, hot, COL.line, 1.5);
    P.text(b[4], X(b[0] + b[2] / 2), Y(b[1] + 22), Math.round(22 * sc), COL.ink, 'center', true);
  });
  const arrows = [[200, 60, 233, 60], [325, 100, 325, 158], [325, 240, 325, 298]];
  if (has.pantry) arrows.push([450, 60, 417, 60]);
  if (has.back) arrows.push([200, 340, 233, 340]);
  arrows.forEach(a => P.line(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), '#A8A398', 3));
  if (highlight && ROUTES[highlight]) {
    ROUTES[highlight].forEach(a => P.line(X(a[0]), Y(a[1]), X(a[2]), Y(a[3]), COL.amber, 9 * sc));
    if (highlight === 'cleaner') {
      P.line(X(305), Y(255), X(345), Y(285), COL.coral, 6 * sc);
      P.line(X(345), Y(255), X(305), Y(285), COL.coral, 6 * sc);
      P.text('不会过来', X(360), Y(270), Math.round(22 * sc), COL.coral, 'left', true);
    }
  }
  const tok = (pos, color, ch) => {
    P.circle(X(pos[0]), Y(pos[1]), 22 * sc, color, '#FFFFFF', 3);
    P.text(ch, X(pos[0]), Y(pos[1]), Math.round(21 * sc), '#FFFFFF', 'center', true);
  };
  tok(MAPTOK.you, COL.teal, '你');
  if (d.cleaner) tok(MAPTOK.cleaner[d.cleaner.node] || MAPTOK.cleaner[0], '#6F93B5', '姨');
  if (d.juan) {
    const jn = d.juan.state === 'report' ? (d.juan.t / d.juan.walk < 1 / 3 ? 'near' : d.juan.t / d.juan.walk < 2 / 3 ? 'far' : 'door')
      : d.juan.state === 'away' ? 'away' : 'seat';
    tok(MAPTOK.juan[jn], COL.purple, '同');
  }
  if (d.hr) tok(MAPTOK.hr[d.hr.node] || MAPTOK.hr[0], '#4A4E69', 'HR');
  tok(MAPTOK.boss[d.boss.node] || MAPTOK.boss[0], COL.coral, '老');
}

// ---------- 游戏画面 ----------
export function drawPlay(P, app, g, d, time) {
  const L = layoutFor(d, g.lv);
  const view = L.view;
  fullRect(P, d, COL.bg);
  P.translate(d.ox, 0);

  if (g.peek === 'front') drawFront(P, g, view);
  else if (g.peek === 'side') drawSide(P, g, view);
  else if (g.peek === 'back') drawBack(P, g, view);
  else {
    if (g.hands === 'phone') drawPhone(P, g, view, 0, true);
    else {
      P.image(app.sheetKey(view), view.x, view.y, view.w, view.h);
      const p = g.handsDur ? 1 - g.handsT / g.handsDur : 1;
      if (g.hands === 'toKeyboard') drawPhone(P, g, view, p * (view.h + 40), false);
      if (g.hands === 'toPhone') drawPhone(P, g, view, (1 - p) * (view.h + 40), false);
    }
    drawPeripheral(P, g, view, g.hands === 'phone');
  }
  if (g.falseAlarmT > 0) drawFalseAlarm(P, g, view);

  // 顶栏和按钮区都是不透明底，顺便盖住画面里伸出去的部分（相当于裁切）
  P.translate(0, 0);
  P.rect(0, 0, d.W, view.y, COL.bg);
  P.rect(0, view.y + view.h, d.W, d.H - view.y - view.h, COL.bg);
  P.translate(d.ox, 0);
  drawHUD(P, app, g, L);
  drawControls(P, app, g, L);
  drawToasts(P, g, view);
  drawHint(P, g, L, d, time);
  if (g.cutscene) drawCutscene(P, d);
  if (app.debug) drawDebug(P, g, view);
  P.translate(0, 0);
}

function drawHUD(P, app, g, L) {
  const y0 = L.hudY;
  const mins = C.START_MINUTES + Math.floor(g.t / C.DAY_SECONDS * C.GAME_MINUTES);
  const hh = Math.floor(mins / 60), mm = mins % 60;
  P.text(g.lv.name + '  ' + hh + ':' + String(mm).padStart(2, '0'), 40, y0 + 55, 36, COL.ink, 'left', true);
  if (Game.inMeeting(g)) {
    P.box(318, y0 + 36, 150, 42, 21, '#FAEEDA', COL.amber, 2);
    P.text('老板开会中', 393, y0 + 57, 22, '#854F0B', 'center', true);
  } else P.text('下班 18:00', 330, y0 + 57, 24, COL.sub, 'left');
  // 手机温度（周五起）：手机图标绿 → 黄 → 红
  const wl = Game.wifiLevel(g);
  if (wl >= 0) {
    const wc = ['#497461', COL.amber, '#E24B4A'][wl];
    P.box(586, y0 + 30, 30, 50, 7, wc, COL.outline, 3);
    P.box(592, y0 + 38, 18, 30, 2, '#FFF5E7');
    if (wl > 0) P.text('!', 601, y0 + 53, 24, wc, 'center', true);
    if (wl === 2) [0, 1, 2].forEach(i => P.line(590 + i * 11, y0 + 14, 590 + i * 11, y0 + 24, wc, 4));
  }
  const pz = L.pause;
  P.box(pz.x, pz.y, pz.w, pz.h, 18, '#E6E1D5');
  P.box(pz.x + 27, pz.y + 20, 10, 34, 3, COL.ink);
  P.box(pz.x + 45, pz.y + 20, 10, 34, 3, COL.ink);
  app.buttons.push({ id: 'pause', rect: { x: pz.x + P.tx, y: pz.y, w: pz.w, h: pz.h } });

  const bx = 40, by = y0 + 104, bw = 500, bh = 24;
  const maxV = g.lv.stars[2];
  P.box(bx, by, bw, bh, 12, '#E2DCCF');
  const fr = Math.min(1, g.moyu / maxV);
  if (fr > 0) P.box(bx, by, Math.max(bh, bw * fr), bh, 12, COL.teal);
  g.lv.stars.forEach((v, i) => {
    const x = bx + bw * (v / maxV);
    P.rect(Math.min(x, bx + bw - 3), by - 6, 3, bh + 12, COL.ink);
    P.text('★'.repeat(i + 1), Math.min(x, bx + bw - 10), by - 16, 16, g.moyu >= v ? COL.amber : COL.faint, 'center');
  });
  P.text('放松 ' + Math.floor(g.moyu) + ' / ' + g.lv.target, 710, by + bh / 2, 28, COL.ink, 'right', true);
}

function drawControls(P, app, g, L) {
  const peekName = { front: '看前方', side: '看旁边', back: '看身后' };
  Object.keys(L.peeks).forEach(dir => {
    const r = L.peeks[dir];
    const on = g.peek === dir;
    P.box(r.x, r.y, r.w, r.h, 26, on ? '#404E64' : COL.panel, '#404E64', 3);
    P.text('按住', r.x + r.w / 2, r.y + r.h * 0.3, 22, on ? '#CFE0F5' : COL.sub, 'center');
    P.text(peekName[dir], r.x + r.w / 2, r.y + r.h * 0.66, 36, on ? '#FFFFFF' : '#404E64', 'center', true);
  });
  const t = L.toggle;
  const label = { phone: '切回工作', toKeyboard: '放手机中…', keyboard: '继续休息', toPhone: '拿手机中…' }[g.hands];
  const fill = g.hands === 'phone' ? COL.blue : g.hands === 'keyboard' ? COL.teal : '#9CA3AF';
  P.box(t.x, t.y, t.w, t.h, 30, fill);
  if (app.ui.dragOverToggle) P.box(t.x - 6, t.y - 6, t.w + 12, t.h + 12, 34, null, COL.amber, 6);
  P.text(label, t.x + t.w / 2, t.y + t.h / 2, 42, '#FFFFFF', 'center', true);
}

function drawToasts(P, g, view) {
  g.toasts.forEach((t, i) => {
    const w = P.measure(t.text, 28, true) + 48;
    P.setAlpha(Math.min(1, t.t * 3));
    P.box(375 - w / 2, view.y + 40 + i * 70, w, 56, 28, 'rgba(40,40,46,0.88)');
    P.text(t.text, 375, view.y + 68 + i * 70, 28, '#FFFFFF', 'center', true);
    P.setAlpha(1);
  });
}

function hintRect(h, L) {
  if (!h || !h.target) return null;
  if (h.target === 'toggle') return L.toggle;
  if (h.target === 'phone') return L.phone;
  return L.peeks[h.target] || null;
}

function drawHint(P, g, L, d, time) {
  const h = g.hint;
  if (!h) return;
  const r = hintRect(h, L);
  if (g.frozen) {
    // 压暗整屏，挖出要点的按钮
    const dim = 'rgba(0,0,0,0.3)';
    const tx = P.tx; P.translate(0, 0);
    if (r) {
      const hx = r.x + tx - 8, hy = r.y - 8, hw = r.w + 16, hh = r.h + 16;
      P.rect(0, 0, d.W, hy, dim);
      P.rect(0, hy + hh, d.W, d.H - hy - hh, dim);
      P.rect(0, hy, hx, hh, dim);
      P.rect(hx + hw, hy, d.W - hx - hw, hh, dim);
    } else P.rect(0, 0, d.W, d.H, dim);
    P.translate(tx, 0);
  }
  if (r) {
    const p = pulse(time);
    P.setAlpha(0.5 + 0.5 * p);
    P.box(r.x - 8, r.y - 8, r.w + 16, r.h + 16, 30, null, COL.amber, 6);
    P.setAlpha(1);
    if (h.target === 'phone') {
      const swipe = g.act.input === 'swipe';
      const yy = swipe ? r.y + r.h * (0.75 - (time % 1) * 0.5) : r.y + r.h / 2;
      const radius = g.act.input === 'tap' ? 23 + 9 * p : 32;
      P.circle(r.x + r.w / 2, yy, radius, 'rgba(239,159,39,0.85)', '#FFFFFF', 4);
    } else {
      P.circle(r.x + r.w / 2 + 60, r.y + r.h / 2 + 10 + p * 10, 32, 'rgba(239,159,39,0.9)', '#FFFFFF', 4);
    }
  }
  // 指向按钮时放在按钮上方；其他情况放在画面上部，不挡住正在看的人
  const by = (h.target === 'phone' || !r) ? L.view.y + 100 : L.ctrlTop - 110;
  const n = h.text.split('\n').length;
  const bh = 40 + n * 46;
  P.box(50, by - bh / 2, 650, bh, 26, '#FFFFFF', COL.amber, 4);
  const longest = Math.max(...h.text.split('\n').map(line => P.measure(line, 32, true)));
  P.lines(h.text, 375, by, Math.min(32, Math.floor(32 * 606 / longest)), COL.ink, 'center', true, 46);
}

function drawFalseAlarm(P, g, view) {
  P.setAlpha(Math.min(1, g.falseAlarmT * 3));
  const m = M.e2, h = 600, w = h * m.w / m.h;
  const bottom = view.y + view.h;
  P.image(m.src, view.x + view.w - w + 10, bottom - h, w, h);
  P.box(40, bottom - 510, 300, 90, 24, COL.panel, COL.outline, 3);
  P.poly([[330, bottom - 482], [372, bottom - 490], [330, bottom - 454]], '#FFFFFF');
  P.text('哟，真努力！', 190, bottom - 465, 36, COL.ink, 'center', true);
  P.setAlpha(1);
}

// 手机发烫的过场（这段时间游戏暂停）
function drawCutscene(P, d) {
  const tx = P.tx; P.translate(0, 0);
  P.rect(0, 0, d.W, d.H, 'rgba(25,25,30,0.75)');
  P.translate(tx, blockTop(d));
  P.box(95, 318, 560, 96, 24, COL.panel, COL.outline, 3);
  P.text('手机太烫，滴滴响了', 375, 366, 36, COL.ink, 'center', true);
  [0, 1, 2].forEach(i => P.line(320 + i * 55, 455, 320 + i * 55, 495, '#F09A5B', 10));
  P.box(265, 515, 220, 390, 34, '#473A35', COL.panel, 5);
  P.box(283, 545, 184, 330, 14, '#E24B4A');
  P.circle(375, 710, 62, '#FFF5E7');
  P.text('!', 375, 710, 92, '#E24B4A', 'center', true);
  P.text('老板听见，过来看看', 375, 975, 36, '#FCD9A8', 'center', true);
  P.translate(tx, 0);
}

function drawDebug(P, g, view) {
  const b = g.boss, c = g.cleaner, j = g.juan, hr = g.hr;
  const rows = [
    't ' + g.t.toFixed(1) + '  hands ' + g.hands + '  peek ' + g.peek + (g.frozen ? '  FROZEN' : ''),
    'boss ' + b.phase + ' n' + b.node + ' w' + b.wait.toFixed(1) + (b.urgent ? ' U' : '') + (b.pendingUrgent ? ' P' : ''),
    c ? 'cleaner ' + c.phase + ' n' + c.node : '',
    hr ? 'hr ' + hr.phase + ' n' + hr.node : '',
    j ? 'juan ' + j.state + ' s' + j.s.toFixed(0) : '',
    g.lv.it ? 'traffic ' + g.traffic.toFixed(0) : '',
  ];
  P.box(10, view.y + 10, 470, 180, 8, 'rgba(0,0,0,0.6)');
  rows.forEach((s, i) => P.text(s, 20, view.y + 30 + i * 28, 18, '#9FE1CB', 'left'));
}

// 坐标按复盘地图的 520 × 390 显示尺寸标定，人物取被抓瞬间的快照。
function drawCaughtMap(P, caught) {
  const { snap, by } = caught;
  const x = 115, y = 674;
  if (!P.image(OFFICE_MAP, x, y, 520, 390)) {
    drawMap(P, x, y + 40, 0.8, snap, null);
    return;
  }
  const mark = (point, label, color) => {
    const [cx, cy] = point;
    const w = P.measure(label, 22, true) + 16;
    P.box(x + cx - w / 2, y + cy - 16, w, 32, 12, color, COL.panel, 2);
    P.text(label, x + cx, y + cy, 22, COL.panel, 'center', true);
  };
  const boss = [[210, 34], [210, 73], [210, 100], [243, 119], [260, 146]];
  const hr = [[42, 349], [75, 331], [144, 324], [215, 305], [260, 275]];
  mark([260, 210], '你', COL.teal);
  if (snap.cleaner) mark([[335, 34], [335, 73], [320, 103], [308, 128]][snap.cleaner.node], '保洁', COL.blue);
  if (snap.juan) {
    const j = snap.juan;
    const walk = [[372, 153], [285, 97], [172, 76]];
    const point = j.state === 'report' ? walk[Math.min(2, Math.floor(3 * j.t / j.walk))]
      : j.state === 'away' ? [137, 37] : [448, 210];
    mark(point, '同事', COL.purple);
  }
  if (snap.hr) mark(hr[snap.hr.node], 'HR', by === 'hr' ? COL.coral : COL.sub);
  mark(boss[snap.boss.node], '老板', by === 'boss' ? COL.coral : COL.sub);
}

// ---------- 被抓（E1 / E4） ----------
export function drawCaught(P, app, g, d) {
  const tx = P.tx;
  P.translate(0, 0);
  P.rect(0, 0, d.W, d.H, 'rgba(25,25,30,0.82)');
  P.translate(d.ox, blockTop(d));
  const byHR = g.caught.by === 'hr';
  const line = byHR ? '小王，来 HR 这边填张表吧。' : '小王，来开会啦。';
  if (!P.image(M[byHR ? 'e4' : 'e1'].src, 75, 0, 600, 600)) P.box(75, 0, 600, 600, 0, '#555');
  P.box(50, 34, 650, 104, 28, COL.panel, COL.outline, 3);
  P.text(line, 375, 86, byHR ? 34 : 40, COL.ink, 'center', true);
  P.text(byHR ? 'HR 看你有空，约你去填表' : '老板看你有空，拉你去开会', 375, 633, 33, COL.panel, 'center', true);
  drawCaughtMap(P, g.caught);
  if (!g.reviveUsed) {
    button(P, app, 'revive', { x: 60, y: 1086, w: 630, h: 96 }, '“再歇一会儿”  继续一次', { fill: COL.amber, size: 32 });
    P.text('每局仅限一次', 375, 1198, 20, '#C9C4B8', 'center');
  }
  button(P, app, 'retry', { x: 60, y: 1222, w: 300, h: 88 }, '重新开始', { fill: COL.panel, color: COL.ink, size: 30 });
  button(P, app, 'menu', { x: 390, y: 1222, w: 300, h: 88 }, '回日历', { fill: COL.panel, color: COL.ink, size: 30 });
  P.translate(tx, 0);
}

// ---------- 封面（S3） ----------
export function drawCover(P, app, d, time) {
  fullRect(P, d, COL.bg);
  drawImgCover(P, M.s3.src, { x: 0, y: 0, w: d.W, h: d.H });
  P.translate(d.ox, 0);
  const tY = d.safeTop + Math.max(150, d.H * 0.14);
  // 白色描边的大标题：先画一圈白字，再画正文
  [[-5, 0], [5, 0], [0, -5], [0, 5], [-4, -4], [4, 4], [-4, 4], [4, -4]].forEach(o =>
    P.text('熬到六点', 375 + o[0], tY + o[1], 110, '#FFFFFF', 'center', true));
  P.text('熬到六点', 375, tY, 110, COL.ink, 'center', true);
  const by = d.H - d.safeBottom - 164;
  P.box(175, by + 5, 400, 92, 20, COL.outline);
  P.box(175, by, 400, 92, 20, COL.panel, COL.outline, 3);
  P.text('点击开始上班', 375, by + 46, 36, COL.ink, 'center', true);
  P.setAlpha(1);
  P.translate(0, 0);
  app.buttons.push({ id: 'cover', rect: { x: 0, y: 0, w: d.W, h: d.H } });
}

// ---------- 日历 ----------
export function drawMenu(P, app, save, d) {
  fullRect(P, d, COL.bg);
  P.translate(d.ox, blockTop(d));
  P.text('熬到六点', 375, 190, 92, COL.ink, 'center', true);
  P.text('第一周', 375, 275, 30, COL.sub, 'center');
  P.text('休息币 ' + save.coins, 375, 335, 30, COL.amber, 'center', true);
  const days = LEVELS.map((lv, i) => ({ name: lv.name, idx: i })).concat(FUTURE_DAYS.map(n => ({ name: n, idx: -1 })));
  days.forEach((dd, i) => {
    const c = i % 3, r = Math.floor(i / 3);
    const rect = { x: 45 + c * 230, y: 400 + r * 250, w: 200, h: 220 };
    const open = dd.idx >= 0 && dd.idx < save.unlocked;
    P.box(rect.x + 2, rect.y + 5, rect.w, rect.h, 12, COL.line);
    P.box(rect.x, rect.y, rect.w, rect.h, 12, open ? COL.panel : '#E9DDCD', open ? COL.ink : COL.line, open ? 3 : 2);
    for (const offset of [42, 158]) {
      P.box(rect.x + offset - 5, rect.y - 9, 10, 23, 5, COL.sub);
    }
    P.line(rect.x + 15, rect.y + 109, rect.x + rect.w - 15, rect.y + 109, COL.line, 2);
    P.text(dd.name, rect.x + rect.w / 2, rect.y + 70, 44, open ? COL.ink : COL.faint, 'center', true);
    if (dd.idx < 0) P.text('敬请期待', rect.x + rect.w / 2, rect.y + 150, 24, COL.faint, 'center');
    else if (!open) P.text('未解锁', rect.x + rect.w / 2, rect.y + 150, 26, COL.faint, 'center');
    else {
      const st = save.stars[dd.idx + 1] || 0;
      P.text('★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st), rect.x + rect.w / 2, rect.y + 145, 36, COL.amber, 'center');
      if (!save.cleared[dd.idx + 1]) P.text('新', rect.x + rect.w - 30, rect.y + 30, 24, COL.coral, 'center', true);
      app.buttons.push({ id: 'day:' + dd.idx, rect: { x: rect.x + P.tx, y: rect.y + P.ty, w: rect.w, h: rect.h } });
    }
  });
  button(P, app, 'rank', { x: 45, y: 940, w: 318, h: 90 }, '战绩榜', { fill: COL.panel, color: COL.ink });
  button(P, app, 'settings', { x: 387, y: 940, w: 318, h: 90 }, '设置', { fill: COL.panel, color: COL.ink });
  P.lines('低头休息时看不见周围，抬头看周围时不算休息。\n有人走到桌前时手里拿着手机，就会被叫走。\n\n切到别的应用时，游戏会自动暂停', 375, 1170, 26, COL.sub, 'center');
  P.translate(0, 0);
}

export function drawSettings(P, app, save, d) {
  fullRect(P, d, COL.bg);
  P.translate(d.ox, blockTop(d));
  P.text('设置', 375, 174, 64, COL.ink, 'center', true);
  const rows = [
    ['salary', '修改月薪' + (save.salary ? '  ¥' + save.salary : '')],
    ['sound', '音效：' + (save.sound ? '开' : '关')],
    ['vibrate', '震动：' + (save.vibrate ? '开' : '关')],
  ];
  if (portal === 'poki') rows.push(['language', 'Language · 中文 / English']);
  rows.push(['reset', '清空存档']);
  rows.forEach(([id, label], i) => button(P, app, id, { x: 100, y: 300 + 130 * i, w: 550, h: 94 }, label, { fill: COL.panel, color: COL.ink }));
  button(P, app, 'menu', { x: 100, y: 1030, w: 550, h: 102 }, '返回', { fill: COL.teal });
  P.translate(0, 0);
}

// ---------- 战绩榜 ----------
export function drawRank(P, app, save, d) {
  fullRect(P, d, COL.bg);
  P.translate(d.ox, blockTop(d));
  P.text('战绩榜', 375, 120, 64, COL.ink, 'center', true);
  P.text('六天最高分合计 ' + bestTotal(save, LEVELS.map(lv => lv.day)), 375, 200, 30, COL.amber, 'center', true);

  // 选哪一天
  LEVELS.forEach((lv, i) => {
    const r = { x: 45 + i * 112, y: 248, w: 100, h: 72 };
    const open = i < save.unlocked, on = i === app.rankDay;
    P.box(r.x, r.y, r.w, r.h, 14, on ? COL.teal : open ? COL.panel : '#E9DDCD', on || open ? COL.outline : COL.line, 3);
    P.text(lv.name, r.x + r.w / 2, r.y + r.h / 2, 28, on ? '#FFFFFF' : open ? COL.ink : COL.faint, 'center', true);
    if (open) app.buttons.push({ id: 'rank:' + i, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
  });

  const box = { x: 45, y: 344, w: 660, h: 730 }, top = box.y + 64, rowH = 65;
  P.box(box.x, box.y, box.w, box.h, 20, COL.panel, COL.outline, 3);
  const cols = [105, 235, 365, 510, 640];
  ['名次', '放松值', '星级', '休息方式', '日期'].forEach((t, i) => P.text(t, cols[i], box.y + 34, 24, COL.sub, 'center'));
  P.line(box.x + 20, top, box.x + box.w - 20, top, COL.line, 2);
  const day = LEVELS[app.rankDay].day, list = dayRecords(save, day);
  if (!list.length) P.lines('这一天还没有记录\n熬到六点就能上榜', 375, box.y + box.h / 2, 32, COL.sub, 'center');
  list.forEach((rec, i) => {
    const cy = top + rowH * i + rowH / 2 + 2, first = i < 3;
    if (app.lastRecord && app.lastRecord.day === day && app.lastRecord.rank === i + 1) P.box(box.x + 12, cy - 28, box.w - 24, 56, 12, '#FBE3BE');
    if (first) P.circle(cols[0], cy, 22, [COL.amber, COL.faint, COL.coral][i]);
    P.text(String(i + 1), cols[0], cy, 28, first ? '#FFFFFF' : COL.sub, 'center', true);
    P.text(String(rec.score), cols[1], cy, 34, COL.ink, 'center', true);
    P.text('★★★'.slice(0, rec.stars) + '☆☆☆'.slice(0, 3 - rec.stars), cols[2], cy, 28, COL.amber, 'center');
    P.text(ACTIVITIES[rec.act] ? ACTIVITIES[rec.act].name : '', cols[3], cy, 26, COL.ink, 'center');
    const t = new Date(rec.time);
    P.text((t.getMonth() + 1) + '/' + t.getDate(), cols[4], cy, 26, COL.sub, 'center');
  });
  button(P, app, 'menu', { x: 100, y: 1106, w: 550, h: 102 }, '返回', { fill: COL.teal });
  P.text('成绩只保存在这台手机上', 375, 1256, 24, COL.sub, 'center');
  P.translate(0, 0);
}

// 路线坐标以地图左上角为原点，按 680 × 510 的显示尺寸标定。
const briefingRoutes = {
  boss: [[280, 107], [280, 147], [340, 147], [340, 181]],
  cleaner: [[425, 107], [425, 147], [392, 147], [392, 166]],
  juan: [[516, 289], [458, 289], [458, 138], [280, 138], [280, 105]],
  hr: [[90, 441], [340, 441], [340, 350]],
};

function drawOfficeBriefing(P, lv) {
  const x = 35, y = 216;
  if (!P.image(OFFICE_MAP, x, y, 680, 510)) {
    drawMap(P, 50, y + 50, 1, { lv, boss: { node: 0 } }, lv.newRoute);
    return;
  }
  const route = briefingRoutes[lv.newRoute];
  if (route) {
    for (let i = 1; i < route.length; i++) {
      const [ax, ay] = route[i - 1], [bx, by] = route[i];
      const length = Math.hypot(bx - ax, by - ay);
      const dx = (bx - ax) / length, dy = (by - ay) / length;
      for (let pos = 0; pos < length; pos += 17) {
        const end = Math.min(pos + 11, length);
        P.line(x + ax + pos * dx, y + ay + pos * dy,
          x + ax + end * dx, y + ay + end * dy, COL.coral, 6);
      }
      if (i === route.length - 1) {
        const tx = x + bx, ty = y + by;
        P.poly([[tx, ty], [tx - 15 * dx + 9 * dy, ty - 15 * dy - 9 * dx],
          [tx - 15 * dx - 9 * dy, ty - 15 * dy + 9 * dx]], COL.coral);
      }
    }
  }
  pill(P, '老板办公室', x + 278, y + 58, 23, COL.ink, COL.panel, COL.line);
  pill(P, '你的工位', x + 245, y + 234, 23, COL.teal, COL.panel, COL.line);
  if (lv.newRoute === 'cleaner') pill(P, '茶水间', x + 425, y + 58, 23, COL.ink, COL.panel, COL.line);
  if (lv.juan) pill(P, '邻座', x + 583, y + 197, 23, COL.ink, COL.panel, COL.line);
  if (lv.hr) pill(P, '后门', x + 76, y + 394, 23, COL.ink, COL.panel, COL.line);
}

// ---------- 开场 ----------
export function drawIntro(P, app, lv, activity, d, replayTutorial) {
  fullRect(P, d, COL.bg);
  P.translate(d.ox, blockTop(d));
  P.imageSub(M.b1.src, 0, 0, M.b1.w, 380, 0, 0, 750, 260);
  P.box(18, 200, 714, 1095, 26, COL.panel, COL.line, 3);
  button(P, app, 'menu', { x: 30, y: 36, w: 130, h: 70 }, '返回', { fill: COL.panel, color: COL.ink, size: 28, stroke: COL.line });
  P.box(186, 37, 500, 150, 18, COL.panel, COL.outline, 3);
  for (const x of [240, 436, 632]) P.box(x, 24, 12, 30, 6, COL.sub);
  P.text(lv.name, 435, 88, 56, COL.ink, 'center', true);
  P.text('今日目标：放松值 ' + lv.target, 435, 149, 29, COL.teal, 'center', true);
  drawOfficeBriefing(P, lv);
  // 说明文字太长时自动缩小字号
  const widest = Math.max.apply(null, lv.intro.split('\n').map(l => P.measure(l, 28)));
  P.lines(lv.intro, 375, 800, Math.min(28, Math.floor(28 * 680 / widest)), COL.ink, 'center');
  if (lv.activities.length > 1) {
    P.text('今天怎么休息？', 375, 890, 28, COL.sub, 'center');
    const n = lv.activities.length, cw = (630 - 20 * (n - 1)) / n;
    lv.activities.forEach((id, i) => {
      const a = ACTIVITIES[id];
      const r = { x: 60 + i * (cw + 20), y: 920, w: cw, h: 130 };
      const on = activity === id;
      P.box(r.x, r.y, r.w, r.h, 24, on ? '#E1F5EE' : COL.panel, on ? COL.teal : COL.line, on ? 4 : 2);
      P.text(a.name, r.x + r.w / 2, r.y + 45, n > 2 ? 30 : 34, on ? COL.teal : COL.ink, 'center', true);
      P.text(a.desc, r.x + r.w / 2, r.y + 95, n > 2 ? 17 : 20, COL.sub, 'center');
      app.buttons.push({ id: 'act:' + id, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
    });
  }
  if (replayTutorial) {
    button(P, app, 'tutorial', { x: 220, y: 1064, w: 310, h: 64 }, '重练本关教学', { fill: COL.panel, color: COL.ink, size: 27 });
  }
  button(P, app, 'start', { x: 60, y: 1150, w: 630, h: 120 }, '开始上班', { fill: COL.teal, size: 44 });
  P.translate(0, 0);
}

// ---------- 结算（E3 / E7） ----------
export function drawResult(P, app, info, save, d) {
  fullRect(P, d, COL.bg);
  P.translate(d.ox, blockTop(d));
  const win = info.result === 'win';
  P.text(win ? '下班！' : '今天没怎么歇，明天再来', 375, 120, win ? 80 : 48, win ? COL.teal : COL.coral, 'center', true);
  if (!P.image(M[win ? 'e3' : 'e7'].src, 75, 180, 600, 300)) P.box(75, 180, 600, 300, 24, '#E9E4D8');
  P.box(75, 180, 600, 300, 4, null, COL.line, 2);
  const st = info.stars;
  [0, 1, 2].forEach(i => P.text(i < st ? '★' : '☆', 285 + i * 90, 555, 72, i < st ? COL.amber : COL.faint, 'center'));
  P.text('放松值 ' + Math.floor(info.moyu) + ' / 目标 ' + info.target, 375, 635, 32, COL.ink, 'center', true);

  // 收益卡
  const card = { x: 60, y: 680, w: 630, h: 250 };
  P.box(card.x, card.y, card.w, card.h, 26, '#FFFFFF', COL.ink, 3);
  P.text(info.levelName + ' · 带薪休息 ' + info.minutes + ' 分钟', 375, card.y + 80, 36, COL.ink, 'center', true);
  if (save.salary > 0) P.text('= 白赚 ¥' + info.income.toFixed(1), 375, card.y + 140, 48, COL.coral, 'center', true);
  else button(P, app, 'salary', { x: 120, y: card.y + 110, w: 510, h: 62 }, '输入月薪，算算带薪收益 ›', { fill: '#FFF4E0', color: '#B45309', size: 28, radius: 18 });
  P.text('差点被叫走 ' + info.closeCalls + ' 次 · 被阿姨夸 ' + info.falseAlarms + ' 次' + (info.revived ? ' · 多歇了一会儿' : ''), 375, card.y + 210, 24, COL.sub, 'center');
  P.text(win ? '+' + info.coins + ' 休息币' + (info.rank ? ' · 本关个人第 ' + info.rank + ' 名' : '') : '没歇够，不发休息币', 375, 965, 28, win ? COL.amber : COL.sub, 'center', true);

  if (info.hasNext) {
    button(P, app, 'next', { x: 60, y: 1010, w: 630, h: 110 }, '下一天', { fill: COL.teal, size: 42 });
    button(P, app, 'retry', { x: 60, y: 1140, w: 300, h: 90 }, '再来一次', { fill: COL.panel, color: COL.ink, size: 30, stroke: COL.line });
    button(P, app, 'copy', { x: 255, y: 1248, w: 240, h: 64 }, '复制战绩', { fill: COL.panel, color: COL.ink, size: 26, stroke: COL.line });
  } else {
    button(P, app, 'retry', { x: 60, y: 1010, w: 630, h: 110 }, '再来一次', { fill: COL.teal, size: 42 });
    button(P, app, 'copy', { x: 60, y: 1140, w: 300, h: 90 }, '复制战绩', { fill: COL.panel, color: COL.ink, size: 30, stroke: COL.line });
  }
  button(P, app, 'menu', { x: 390, y: 1140, w: 300, h: 90 }, '回日历', { fill: COL.panel, color: COL.ink, size: 30, stroke: COL.line });
  P.translate(0, 0);
}

// ---------- 覆盖层 ----------
export function drawPause(P, app, d) {
  fullRect(P, d, 'rgba(0,0,0,0.5)');
  const cy = d.H / 2;
  P.translate(d.ox, Math.round(cy - 650));
  P.box(115, 430, 520, 440, 30, '#FFFFFF');
  P.text('已暂停', 375, 500, 48, COL.ink, 'center', true);
  button(P, app, 'resume', { x: 165, y: 560, w: 420, h: 100 }, '继续', { fill: COL.teal, size: 38 });
  button(P, app, 'quit', { x: 165, y: 690, w: 420, h: 100 }, '回日历', { fill: COL.panel, color: COL.ink, size: 34, stroke: COL.line });
  P.text('切到别的应用时游戏会自动暂停', 375, 830, 22, COL.sub, 'center');
  P.translate(0, 0);
}

export function drawCountdown(P, n, d) {
  fullRect(P, d, 'rgba(0,0,0,0.35)');
  P.circle(d.W / 2, d.H / 2, 110, 'rgba(255,255,255,0.92)');
  P.text(String(n), d.W / 2, d.H / 2 + 4, 120, COL.ink, 'center', true);
}

export function drawLoading(P, d, progress) {
  fullRect(P, d, COL.bg);
  P.text('熬到六点', d.W / 2, d.H / 2 - 60, 72, COL.ink, 'center', true);
  P.box(d.W / 2 - 200, d.H / 2 + 20, 400, 20, 10, '#E2DCCF');
  if (progress > 0) P.box(d.W / 2 - 200, d.H / 2 + 20, Math.max(20, 400 * progress), 20, 10, COL.teal);
}
