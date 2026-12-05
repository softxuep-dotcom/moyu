import { portal, FEATURES, VERSION } from '../platform.js';
import { t, num, lang, langs, langName } from '../text/index.js';
// 熬到六点 —— 画面（Phaser 版）
// 每帧按当前状态把整屏重画一遍（见 engine/painter.js）。坐标：x 在 750 宽的内容列里，y 是屏幕坐标。
import { CONFIG as C, LEVELS, MODS, DAYS_PER_PAGE, ACTIVITIES, VIDEOS } from '../logic/config.js';
import { Game } from '../logic/game.js';
import { dayRecords, bestTotal } from '../logic/records.js';
import M from '../assets-manifest.json';
import UI from '../ui-manifest.json';
import { BASE_W as W, playLayout, blockTop, bgFit } from '../engine/layout.js';

export const COL = {
  bg: '#FFF0D8', ink: '#503326', sub: '#705D54', faint: '#796D62', line: '#C6A27E',
  teal: '#68783D', coral: '#B34F37', amber: '#A46124', blue: '#455974', purple: '#796780',
  panel: '#FFF5E2', outline: '#503326',
};

const OFFICE_MAP = portal === 'wechat' ? 'assets/office-map.jpg' : 'assets/office-map.webp';

// 所有要加载的图（键就是路径）。firstDay：只要第一天用得到的（Poki 新玩家先加载这些，其余进游戏后再补）
export function allImagePaths(firstDay = false) {
  const out = [OFFICE_MAP];
  out.push(ENDING_ART);

  if (firstDay) {
    ['b1', 'b1_hand', 'b2', 'b2_open', 'e1', 'desk-shadow'].forEach(k => out.push(M[k].src));
    M.videos.slice(0, 3).forEach(s => out.push(s));
    M.sprites.boss.concat(M.sprites.player.slice(0, 2)).forEach(s => out.push(s.src));
    out.push(UI.src);
    return out;
  }
  ['b1', 'b1_hand', 'b2', 'b2_open', 'b3', 'b4', 'b4_open', 'b4_face', 'e1', 'e2', 'e3', 'e4', 'e7', 'e8', 's3', 'desk-shadow', 'hr-reflection']
    .forEach(k => M[k] && out.push(M[k].src));
  (M.videos || []).forEach(s => out.push(s));
  (M.games || []).forEach(s => out.push(s));
  ['boss', 'cleaner', 'hr'].forEach(n => M.sprites[n].forEach(s => out.push(s.src)));   // 画面里只画这三种人
  M.sprites.player.slice(0, 2).forEach(s => out.push(s.src));
  out.push(UI.src);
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
// 图标（tools/build_ui.py 出的图集），size 是长边
function icon(P, name, cx, cy, size) {
  const [x, y, w, h] = UI[name], k = size / Math.max(w, h);
  return P.imageSub(UI.src, x, y, w, h, cx - w * k / 2, cy - h * k / 2, w * k, h * k);
}
// 手势：指尖在 (x, y)
function drawHand(P, x, y, pressed, s = 0.8) {
  const [hx, hy, hw, hh] = UI[pressed ? 'hand1' : 'hand0'];
  P.imageSub(UI.src, hx, hy, hw, hh, x - UI.tip[0] * s, y - UI.tip[1] * s, hw * s, hh * s);
}
// 头顶气泡：里面一个图标
function bubble(P, cx, cy, r, name) {
  P.poly([[cx - r * 0.35, cy + r * 0.8], [cx + r * 0.35, cy + r * 0.8], [cx, cy + r * 1.5]], COL.outline);
  P.circle(cx, cy, r + 3, COL.outline); P.circle(cx, cy, r, '#FFFFFF');
  icon(P, name, cx, cy, r * 1.35);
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
// 文字限宽：中文版保持原样（0 = 不限），其他语言放不下就自动缩小
const cap = w => (lang === 'zh' ? 0 : w);
function pulse(time, speed) { return 0.5 + 0.5 * Math.sin(time * (speed || 6)); }
// 宽屏的整页背景：两侧淡淡的办公室，中间一列保持纯色好读
function pageBg(P, d) {
  fullRect(P, d, COL.bg);
  P.translate(0, 0);
}
function fullRect(P, d, color) {
  const tx = P.tx, ty = P.ty;
  P.translate(0, 0); P.rect(0, 0, d.W, d.H, color); P.translate(tx, ty);
}
function button(P, app, id, r, label, opts) {
  opts = opts || {};
  const pressed = app && app.pressedId === id;
  const radius = opts.radius || Math.min(58, r.h / 2);
  P.box(r.x, r.y + 5, r.w, r.h, radius, COL.outline);
  P.box(r.x, r.y + (pressed ? 3 : 0), r.w, r.h, radius, opts.fill || COL.teal, opts.stroke || COL.outline, opts.lw || 3);
  P.box(r.x + 5, r.y + (pressed ? 3 : 0) + 4, r.w - 10, r.h - 9, Math.max(2, radius - 4), null, 'rgba(255,241,202,0.58)', 2);
  const size = opts.size || 34;
  const width = Math.max(...label.split('\n').map(line => P.measure(line, size, true)));
  const fit = Math.min(size, Math.floor(size * (r.w - 24) / Math.max(width, 1)));
  P.lines(label, r.x + r.w / 2, r.y + r.h / 2 + (pressed ? 3 : 0), fit, opts.color || '#FFFFFF', 'center', true);
  if (app) app.buttons.push({ id, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
}
function pill(P, str, cx, cy, px, color, bg, border, minX, maxX) {
  const w = P.measure(str, px, true) + 40;
  if (maxX && lang !== 'zh') cx = Math.max(minX + w / 2, Math.min(maxX - w / 2, cx));   // 外文长，别伸出地图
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
  P.text(text, r.x + r.w / 2, fresh != null ? py + 22 : py + 27, 22, on ? '#FFFFFF' : '#FCD9A8', 'center', true, cap(pw - 16));
  if (fresh > 0) P.box(px + 12, py + 41, (pw - 24) * fresh, 6, 3, COL.teal);
}

function drawScreenContent(P, g, r) {
  if (g.act.input === 'hold') {
    // 打小游戏：一局一个画面；没按住就暗下来
    const src = M.games && M.games[g.contentIndex % M.games.length];
    if (!src || !drawImgCover(P, src, r)) missing(P, r, 'P2');
    if (!g.holding) P.rect(r.x, r.y, r.w, r.h, 'rgba(0,0,0,0.45)');
    else drawRound(P, r, g.round / g.act.roundTime);
    if (g.holding) freshPill(P, r, t('fresh.round', { n: num(g.act.roundGain, 1) }), true, g.round / g.act.roundTime);
    else freshPill(P, r, t(g.brokenT > 0 ? 'fresh.broken' : 'fresh.hold'), false, null);
  } else {
    const src = M.videos && M.videos[g.contentIndex % M.videos.length];
    if (!src || !drawImgCover(P, src, r)) {
      const v = VIDEOS[g.contentIndex % VIDEOS.length];
      P.rect(r.x, r.y, r.w, r.h, v.color);
      P.lines(v.title, r.x + r.w / 2, r.y + r.h * 0.45, 30, COL.ink, 'center', true);
    }
    const n = Game.tapsPerSecond(g);
    freshPill(P, r, n ? t('fresh.rate', { n: num(n * g.act.perTap, 1) }) : t('fresh.tap'), n > 0, null);
  }
  drawPops(P, g, r);
  drawReflection(P, g, r);
}

// 打小游戏：这一局的进度圈，转满就到账
function drawRound(P, r, k) {
  const cx = r.x + r.w / 2, cy = r.y + 86, R = 44;
  P.circle(cx, cy, R + 10, 'rgba(40,35,32,0.6)');
  P.arc(cx, cy, R, 0, Math.PI * 2, 'rgba(255,255,255,0.25)', 11);
  if (k > 0) P.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, k), '#7FD8B4', 11);
}
// 涨分时手机上冒 +几：刷视频是一个累计的数字，点一下跳一下，停手就散；打完一局是 +一局的分，往上飘
function drawPops(P, g, r) {
  if (g.act.input === 'tap') {
    if (g.gainT > 0.9) return;
    const bump = g.gainT < 0.12 ? 1 - g.gainT / 0.12 : 0;
    P.setAlpha(g.gainT < 0.55 ? 1 : (0.9 - g.gainT) / 0.35);
    plus(P, '+' + num(g.streak, g.streak < 10 ? 2 : 1), r.x + r.w / 2, r.y + r.h * 0.66, bump > 0.4 ? 74 : 62);
    P.setAlpha(1);
    return;
  }
  for (const p of g.pops) {
    const k = p.t / 0.9;
    P.setAlpha(k < 0.6 ? 1 : (1 - k) / 0.4);
    plus(P, '+' + num(p.n, 1), r.x + r.w / 2, r.y + r.h * 0.5 - k * 90, k < 0.12 ? 92 : 78);
  }
  P.setAlpha(1);
}
function plus(P, str, x, y, px) {
  [[-3, 0], [3, 0], [0, -3], [0, 4], [-2, -2], [2, 3], [-2, 3], [2, -2]].forEach(o => P.text(str, x + o[0], y + o[1], px, '#5A3A1E', 'center', true));
  P.text(str, x, y, px, '#FFD76A', 'center', true);
}
const BAR = { x: 40, dy: 104, w: 500, h: 24 };
const barTip = g => BAR.x + Math.max(BAR.h / 2, BAR.w * Math.min(1, g.moyu / g.lv.stars[2]));
// 从手机飞到进度条的心：让人看出来进度条是这样涨的
function drawFlies(P, g, L) {
  if (g.hands !== 'phone' || g.peek) return;
  const r = L.phone, tx = barTip(g), ty = L.hudY + BAR.dy + BAR.h / 2;
  for (const p of g.pops) {
    const k = Math.min(1, p.t / 0.55);
    if (k >= 1) continue;
    const e = k * k * (3 - 2 * k), x0 = r.x + r.w * (p.round ? 0.5 : 0.27) + Math.sin(p.k * 2.4) * 30, y0 = r.y + r.h * 0.6;
    const n = p.round ? 5 : 1;
    for (let i = 0; i < n; i++) heart(P, x0 + (tx - x0) * e - Math.sin(k * Math.PI) * (50 + i * 34 - (n > 1 ? 70 : 0)), y0 + (ty - y0) * e, p.round ? 20 : 15 + (p.k % 3) * 2);
  }
}
function heart(P, x, y, s) {
  const pts = [];
  for (let i = 0; i < 28; i++) {
    const a = Math.PI * 2 * i / 28;
    pts.push([x + s * Math.pow(Math.sin(a), 3), y - s / 16 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a))]);
  }
  P.poly(pts.map(([px, py]) => [x + (px - x) * 1.25, y + (py - y) * 1.25]), 'rgba(255,255,255,0.9)');
  P.poly(pts, '#F0566B');
}

// HR 走到身后时，手机屏幕上映出一个模糊的人影（屏幕反光）
function drawReflection(P, g, r) {
  const lvl = Game.reflectLevel(g);
  if (lvl <= 0) return;
  const w = r.w * 0.5;
  const sprite = M['hr-reflection'];
  P.setAlpha(lvl);
  // 第四天第一次出现：轻轻晃，把人的眼睛引过去
  const sway = g.tut && g.tut.day === 4 && g.frozen ? Math.sin(g.clock * 7) * r.w * 0.025 : 0;
  P.image(sprite.src, r.x + r.w * 0.44 + sway, r.y + r.h * 0.03, w, w * sprite.h / sprite.w);
  P.setAlpha(1);
  P.poly([[r.x + r.w * 0.15, r.y], [r.x + r.w * 0.35, r.y], [r.x + r.w * 0.05, r.y + r.h * 0.6], [r.x - r.w * 0.15, r.y + r.h * 0.6]],
    'rgba(255,255,255,' + (lvl * 0.5) + ')');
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
  const tex = scene.textures.createCanvas(key, Math.round(w * res), Math.round(h * res));
  const ctx = tex.getContext();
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
  ctx.fillStyle = COL.ink; ctx.fillText(t('sheet.1'), ix + 115, iy + ih - 22);
  ctx.fillStyle = COL.sub; ctx.fillText(t('sheet.2'), ix + 205, iy + ih - 22);
  tex.refresh();
  return key;
}

// ---------- 看前方（B2） ----------
// 站位：[脚底 x, 脚底 y, 站直身高]，写的是原布局（画面 750×860）里的值，下面换算成背景图坐标
const ARTPOS = {
  boss: { 1: [277, 628, 200], 2: [335, 700, 320], 3: [300, 860, 540], 4: [375, 1190, 900] },
  cleaner: { 1: [481, 628, 200], 2: [425, 700, 320], 3: [470, 860, 540] },
};
const ARTPOS_IMG = {};
Object.keys(ARTPOS).forEach(k => { ARTPOS_IMG[k] = {}; Object.keys(ARTPOS[k]).forEach(n => { ARTPOS_IMG[k][n] = imgPos(ARTPOS[k][n]); }); });

function artPose(w) {
  if (w.kind === 'boss') return w.phase === 'return' ? 4 : w.node === 4 ? 2 : w.node === 1 ? 1 : 0;
  return w.phase === 'return' ? 3 : w.node === 3 ? 1 : 0;
}

function drawFront(P, g, view) {
  const f = fitOf('b2', view);
  if (!drawBg(P, 'b2', f, view)) { missing(P, view, 'B2'); return; }
  // 只把开门图里门的那一块贴上来，拼出只开左门 / 只开右门 / 都开
  const patch = r => P.imageSub(M.b2_open.src, r.x, r.y, r.w, r.h, f.x(r.x), f.y(r.y), r.w * f.s, r.h * f.s);
  if (g.boss.node >= 1) patch(M.b2.doorL);
  if (g.cleaner && g.cleaner.node >= 1) patch(M.b2.doorR);

  const list = [];
  for (const w of g.walkers) {
    const p = w.node > 0 && ARTPOS_IMG[w.kind] && ARTPOS_IMG[w.kind][w.node];
    if (p) list.push({ kind: w.kind, p, pose: artPose(w) });
  }
  list.sort((a, b) => a.p[1] - b.p[1]).forEach(it => {
    drawSprite(P, it.kind, it.pose, f.x(it.p[0]), f.y(it.p[1]), it.p[2] * f.s);
  });
  // 保洁阿姨无害：头顶一个音符
  const cl = g.cleaner && g.cleaner.node > 0 && ARTPOS_IMG.cleaner && ARTPOS_IMG.cleaner[g.cleaner.node];
  if (cl) { const r = Math.max(30, cl[2] * f.s * 0.1); bubble(P, f.x(cl[0]), Math.max(view.y + r + 8, f.y(cl[1]) - cl[2] * f.s - r * 1.2), r, 'note'); }
  // 显示器那一条重新盖上：站到桌前的人，下半身在显示器后面
  const my = M.b2.monitorTop;
  P.imageSub(M.b2.src, f.sx, my, f.visW, M.b2.h - my, view.x, f.y(my), view.w, (M.b2.h - my) * f.s);
}

// 保洁课：看前方时，是她就绿框 + 手机 ✓（0.5 秒后弹出），是老板就红框
function drawLesson2Front(P, g, view) {
  const s = Game.lesson2(g);
  if (s !== 'see' && s !== 'boss-seen') return;
  const ok = s === 'see', c = ok ? COL.teal : COL.coral;
  for (let i = 0; i < 3; i++) P.box(view.x + 6 + i * 9, view.y + 6 + i * 9, view.w - 12 - i * 18, view.h - 12 - i * 18, 24, null, ok ? 'rgba(92,170,130,' + (0.85 - i * 0.25) + ')' : 'rgba(214,84,74,' + (0.85 - i * 0.25) + ')', 9);
  if (!ok) return;
  const k = pop(g.tut.t - 0.5);
  if (k <= 0) return;
  const cx = view.x + 150, cy = view.y + view.h - 150;
  P.circle(cx, cy, 86 * k, COL.outline); P.circle(cx, cy, 80 * k, '#FFFFFF', c, 6);
  icon(P, 'phone', cx, cy, 96 * k);
  icon(P, 'yes', cx + 62 * k, cy - 58 * k, 70 * k);
}

// ---------- 看旁边（B3）：底图 + 只换同事那一块 ----------
function drawSide(P, g, view) {
  const f = fitOf('b3', view);
  if (!drawBg(P, 'b3', f, view)) { missing(P, view, 'B3'); return; }
  const j = g.juan;
  const look = { squint: ['look', t('look.squint')], stare: ['stare', t('look.stare')] }[j && j.state];
  const p = look && M.b3.patches[look[0]];
  if (p) P.image(p.src, f.x(p.x), f.y(p.y), p.w * f.s, p.h * f.s);
  // 状态标签放在隔板上
  const staring = !!j && j.state === 'stare';
  if (look) bubble(P, 375, f.y(M.b3.partitionTop) - 50, 52, 'docs');
  pill(P, look ? look[1] : t('look.work'), 375, f.y(M.b3.partitionTop) + 70, 30, staring ? '#FFFFFF' : COL.ink, staring ? COL.coral : COL.panel, COL.outline);
}

// ---------- 看身后（B4）：手机前置摄像头 ----------
const BACKPOS = { 1: [504, 655, 205], 2: [520, 745, 340], 3: [548, 872, 540], 4: [500, 1030, 760] };
const BACKPOS_IMG = {};
Object.keys(BACKPOS).forEach(n => { BACKPOS_IMG[n] = imgPos(BACKPOS[n]); });
function hrPose(w) { return w.phase === 'return' ? 3 : w.node === 4 ? 2 : w.node === 1 ? 0 : 1; }

// First HR lesson: show the inspection ending in a small rear-view inset.
function drawHrLessonInset(P, g, view) {
  if (g.state !== 'play' || g.tut?.day !== 4 || g.tut.step !== 'wait' || g.peek) return;
  const hr = g.hr;
  if (hr.phase === 'home' || (hr.phase === 'return' && !(g.clock - g.hrLessonSafeAt < 0.55))) return;
  const x = view.x + view.w - 302, y = view.y + 202, w = 280, h = 206;
  P.box(x - 4, y - 4, w + 8, h + 8, 4, COL.outline);
  P.imageSub(M.b4.src, 290, 300, 640, 470, x, y, w, h);
  if (hr.phase === 'return') return;
  const leaving = hr.phase === 'inspect' ? Math.max(0, 1 - hr.wait / 1.5) : 0;
  const walk = leaving * leaving * (3 - 2 * leaving);
  const height = 178 - 100 * walk;
  drawSprite(P, 'hr', leaving > 0 ? 3 : hrPose(hr), x + 92 + 103 * walk,
    y + 198 - 35 * walk, height);
}

function drawBack(P, g, view) {
  const f = fitOf('b4', view);
  if (!drawBg(P, 'b4', f, view)) { missing(P, view, 'B4'); return; }
  const d = M.b4.door;
  if (g.hr && g.hr.node >= 1) P.imageSub(M.b4_open.src, d.x, d.y, d.w, d.h, f.x(d.x), f.y(d.y), d.w * f.s, d.h * f.s);
  const w = g.hr;
  if (w && w.node > 0) {
    const p = BACKPOS_IMG[w.node];
    drawSprite(P, 'hr', hrPose(w), f.x(p[0]), f.y(p[1]), p[2] * f.s);
    const r = Math.max(30, p[2] * f.s * 0.08);
    bubble(P, f.x(p[0]), Math.max(view.y + r + 8, f.y(p[1]) - p[2] * f.s - r), r, 'form');
  }
  drawBg(P, 'b4_face', fitOf('b4_face', view), view); // 小王的脸在最前面，挡住身后的 HR
  // 前置摄像头取景框：四角压暗 + 圆角边框
  P.image('vignette', view.x, view.y, view.w, view.h);
  P.box(view.x + 14, view.y + 14, view.w - 28, view.h - 28, 36, null, 'rgba(255,255,255,0.7)', 3);
  P.circle(52, view.y + 50, 9, '#E24B4A');
  P.text(t('cam'), 70, view.y + 51, 20, '#FFFFFF', 'left', true);
}

// ---------- 周边预兆 ----------
// 桌面上的人影（像定调效果图那样投在 B1 桌面上），坐标写在原布局里再换算
function drawDeskShadow(P, view, lvl, dx = 0) {
  const f = fitOf('b1', view);
  const h = 310 + lvl * 155;
  const w = h * 1.55;
  P.setAlpha(lvl);
  P.image(M['desk-shadow'].src, f.x(547 - w / 2) + dx, f.y(M.b1.deskBottom - h), w * f.s, h * f.s);
  P.setAlpha(1);
}

function drawPeripheral(P, g, view, onDesk) {
  let lvl = Game.shadowLevel(g), dx = 0;
  // 保洁课第 4 步：她拖完地走开，影子往旁边滑、变淡（只在这一课里，平时滑开等于提前告诉玩家）
  const c = g.cleaner;
  if (Game.lesson2(g) === 'leave' && c.phase === 'return' && c.node === 3) {
    const k = Math.min(1, 1 - c.wait / Game.returnStep(c));
    dx = k * view.w * 0.6; lvl *= 1 - k * 0.8;
  }
  if (lvl > 0 && onDesk) drawDeskShadow(P, view, lvl, dx);
  else if (lvl > 0) {
    // 工作画面：人影投在表格上沿
    P.setAlpha(lvl);
    P.image('grad-v', view.x, view.y, view.w, 320);
    P.image(M['desk-shadow'].src, 220, view.y, 310, 150);
    P.setAlpha(1);
  }
}

// ---------- 小地图（开场、复盘） ----------
const MAPBOX = {
  office: [20, 20, 180, 80, t('map.office')],
  far: [235, 20, 180, 80, t('map.far')],
  pantry: [450, 20, 180, 80, t('map.pantry')],
  near: [235, 160, 180, 80, t('map.near')],
  desk: [235, 300, 180, 80, t('map.desk')],
  juan: [450, 300, 180, 80, t('map.juan')],
  back: [20, 300, 180, 80, t('map.back')],
};
const MAPTOK = {
  boss: { 0: [110, 74], 1: [196, 74], 2: [290, 74], 3: [290, 214], 4: [290, 354] },
  cleaner: { 0: [540, 74], 1: [454, 74], 2: [360, 74], 3: [360, 214] },
  juan: { seat: [540, 354] },
  hr: { 0: [110, 354], 1: [192, 354], 2: [218, 354], 3: [252, 370], 4: [262, 336] },
  you: [370, 354],
};
const ROUTES = {
  boss: [[200, 60, 235, 60], [325, 100, 325, 160], [325, 240, 325, 300]],
  cleaner: [[450, 60, 415, 60], [325, 100, 325, 160]],
  juan: [[450, 340, 415, 340]],
  hr: [[200, 340, 235, 340]],
};

// d: { lv, boss:{node}, cleaner, hr, juan:{state} }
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
      P.text(t('map.stops'), X(360), Y(270), Math.round(22 * sc), COL.coral, 'left', true);
    }
  }
  const tok = (pos, color, ch) => {
    P.circle(X(pos[0]), Y(pos[1]), 22 * sc, color, '#FFFFFF', 3);
    P.text(ch, X(pos[0]), Y(pos[1]), Math.round(21 * sc), '#FFFFFF', 'center', true);
  };
  tok(MAPTOK.you, COL.teal, t('tok.you'));
  if (d.cleaner) tok(MAPTOK.cleaner[d.cleaner.node] || MAPTOK.cleaner[0], '#6F93B5', t('tok.cleaner'));
  if (d.juan) {
    tok(MAPTOK.juan.seat, COL.purple, t('tok.juan'));
  }
  if (d.hr) tok(MAPTOK.hr[d.hr.node] || MAPTOK.hr[0], '#4A4E69', t('mod.hr'));
  tok(MAPTOK.boss[d.boss.node] || MAPTOK.boss[0], COL.coral, t('tok.boss'));
}

// ---------- 游戏画面 ----------
export function drawPlay(P, app, g, d, time) {
  const L = layoutFor(d, g.lv);
  const view = L.view;
  fullRect(P, d, COL.bg);
  P.translate(d.ox, 0);

  if (g.peek === 'front') { drawFront(P, g, view); drawLesson2Front(P, g, view); }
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
  drawHrLessonInset(P, g, view);
  if (g.lv.day === 1) drawDayOne(P, g, view);
  if (Game.isDark(g)) drawDark(P, g, L);
  if (g.falseAlarmT > 0) drawFalseAlarm(P, g, view);

  // 顶栏和按钮区都是不透明底，顺便盖住画面里伸出去的部分（相当于裁切）
  P.translate(0, 0);
  P.rect(0, 0, d.W, view.y, COL.bg);
  P.rect(0, view.y + view.h, d.W, d.H - view.y - view.h, COL.bg);
  if (d.ox > 0) { P.rect(0, view.y, d.ox, view.h, COL.bg); P.rect(d.ox + W, view.y, d.W - d.ox - W, view.h, COL.bg); }
  if (FEATURES.sidePanels && d.ox >= 330) drawSidePanels(P, g, d);
  P.translate(d.ox, 0);
  drawHUD(P, app, g, L);
  drawFlies(P, g, L);
  drawControls(P, app, g, L, time);
  drawToasts(P, g, view);
  if (g.state === 'play') drawHint(P, g, L, d, time, app.kbd);
  drawCheer(P, app.cheer, view);
  if (app.debug) drawDebug(P, g, view);
  P.translate(0, 0);
}

function drawHUD(P, app, g, L) {
  const y0 = L.hudY;
  const mins = C.START_MINUTES + Math.floor(g.t / Game.daySeconds(g) * C.GAME_MINUTES);
  const hh = Math.floor(mins / 60), mm = mins % 60;
  const day = g.lv.name + '  ' + hh + ':' + String(mm).padStart(2, '0');
  P.box(16, y0 + 16, 718, 88, 36, COL.line);
  P.box(16, y0 + 12, 718, 88, 36, COL.panel, COL.outline, 3);
  P.text(day, 40, y0 + 55, 36, COL.ink, 'left', true);
  const x1 = Math.max(330, 64 + P.measure(day, 36, true));
  if (Game.isDark(g)) P.text(t('hud.dark', { n: Math.ceil(Game.darkLeft(g)) }), x1, y0 + 57, 24, COL.coral, 'left', true, cap(570 - x1));
  else P.text(t('hud.off'), x1, y0 + 57, 24, COL.sub, 'left', false, cap(570 - x1));
  const pz = L.pause;
  P.box(pz.x, pz.y, pz.w, pz.h, 20, '#F2C894', COL.outline, 3);
  P.box(pz.x + 27, pz.y + 20, 10, 34, 3, COL.ink);
  P.box(pz.x + 45, pz.y + 20, 10, 34, 3, COL.ink);
  app.buttons.push({ id: 'pause', rect: { x: pz.x + P.tx, y: pz.y, w: pz.w, h: pz.h } });

  const bx = BAR.x, by = y0 + BAR.dy, bw = BAR.w, bh = BAR.h;
  const bump = g.gainT < 0.22 ? 1 - g.gainT / 0.22 : 0;   // 刚涨分：进度条亮一下、数字跳一下
  const maxV = g.lv.stars[2];
  if (bump > 0) { P.setAlpha(bump); P.box(bx - 5, by - 5, bw + 10, bh + 10, 17, '#F6C768'); P.setAlpha(1); }
  if (Game.lesson2(g) === 'leave' && g.tut.t < 1.2) { P.setAlpha(pulse(g.tut.t, 12)); P.box(bx - 8, by - 8, bw + 16, bh + 16, 18, '#7FD8B4'); P.setAlpha(1); }
  P.box(bx, by, bw, bh, 12, '#E8CFAE', COL.line, 2);
  const fr = Math.min(1, g.moyu / maxV);
  // 按住打小游戏：这一局快要到手的分先画成浅色，松手就没了
  if (g.holding && g.round > 0) {
    const ghost = Math.min(1, (g.moyu + g.act.roundGain * g.round / g.act.roundTime) / maxV);
    P.box(bx, by, Math.max(bh, bw * ghost), bh, 12, '#EBC48A');
  }
  if (fr > 0) P.box(bx, by, Math.max(bh, bw * fr), bh, 12, g.moyu >= g.lv.target ? COL.teal : COL.amber);
  if (bump > 0) P.circle(barTip(g), by + bh / 2, 13 + 9 * bump, '#FFFFFF', COL.amber, 4);
  g.lv.stars.forEach((v, i) => {
    const x = bx + bw * (v / maxV);
    P.rect(Math.min(x, bx + bw - 3), by - 6, 3, bh + 12, COL.ink);
    P.text('★', Math.min(x, bx + bw - 10), by - 16, 16, g.moyu >= v ? COL.amber : COL.faint, 'center');
  });
  // 显示到下一颗星还差多少
  const next = g.lv.stars.find(v => g.moyu < v) || maxV;
  P.text(t('hud.score', { n: num(Math.floor(g.moyu * 10 + 1e-6) / 10, 1), max: next }), 712, by + bh / 2, bump > 0.4 ? 31 : 28, bump > 0.4 ? COL.amber : COL.ink, 'right', true, 160);
}

// 宽屏两侧：左边按键，右边这一关要提防谁
function drawSidePanels(P, g, d) {
  const w = Math.min(560, d.ox - 80), lx = (d.ox - w) / 2, rx = d.W - d.ox + (d.ox - w) / 2;
  const panel = (x, title, rows, draw) => {
    const rh = 104, h = 120 + rows.length * rh, y = Math.round((d.H - h) / 2);
    P.box(x, y, w, h, 28, COL.panel, COL.line, 3);
    P.text(title, x + w / 2, y + 60, 46, COL.ink, 'center', true, w - 40);
    rows.forEach((r, i) => draw(r, x, y + 120 + i * rh + rh / 2 - 8));
  };
  const keys = Game.shows(g, 'look') ? [['↑', t('peek.front')]] : [];
  if (g.lv.peeks.includes('side')) keys.push(['→', t('peek.side')]);
  if (g.lv.peeks.includes('back')) keys.push(['←', t('peek.back')]);
  if (Game.shows(g, 'toggle')) keys.push([t('keys.space'), t('keys.toggle')]);
  keys.push(['↓', t('keys.use')], [t('keys.esc'), t('keys.pause')]);
  panel(lx, t('keys.title'), keys, ([k, label], x, cy) => {
    P.box(x + 30, cy - 36, 140, 72, 16, '#FFFFFF', COL.outline, 3);
    P.text(k, x + 100, cy, 34, COL.ink, 'center', true, 120);
    P.lines(label, x + 194, cy, label.includes('\n') ? 32 : 36, COL.ink, 'left', true, 38, w - 214);
  });
  if (!Game.shows(g, 'toggle')) return;   // 第一天开头：还没轮到的先不说
  const cues = ['boss'];
  if (g.cleaner) cues.push('cleaner');
  if (g.juan) cues.push('juan');
  if (g.hr) cues.push('hr');
  if (g.dark) cues.push('dark');
  const color = { boss: COL.coral, cleaner: COL.blue, juan: COL.purple, hr: '#4A4E69', dark: COL.ink };
  const name = { boss: 'who.boss', cleaner: 'who.cleaner', juan: 'who.juan', hr: 'mod.hr', dark: 'mod.dark' };
  panel(rx, t('cues.title'), cues, (k, x, cy) => {
    P.circle(x + 54, cy, 18, color[k]);
    P.text(t(name[k]), x + 92, cy - 22, 36, COL.ink, 'left', true, w - 120);
    P.text(t('cues.' + k), x + 92, cy + 22, 30, COL.sub, 'left', false, w - 120);
  });
}

// 按钮：图标为主、文字为辅。k 是弹出动画的大小
function iconButton(P, r, k, o) {
  const w = r.w * k, h = r.h * k, x = r.x + (r.w - w) / 2, y = r.y + (r.h - h) / 2;
  P.box(x, y, w, h, 28, o.fill, o.stroke, o.stroke ? 3 : 0);
  if (k < 0.9) return;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, is = r.h * 0.72;
  if (r.w > 300) {
    const px = P.fit(o.label, o.size, r.w - is - 70, true), tw = P.measure(o.label, px, true), left = cx - (is + 22 + tw) / 2;
    icon(P, o.icon, left + is / 2, cy, is);
    P.text(o.label, left + is + 22, cy, px, o.color, 'left', true);
  } else {
    icon(P, o.icon, cx, r.y + r.h * 0.37, r.h * (o.icon === 'side' ? 0.85 : 0.58));
    P.text(o.label, cx, r.y + r.h * 0.83, 26, o.color, 'center', true, r.w - 16);
  }
}
function drawControls(P, app, g, L, time) {
  const s2 = Game.lesson2(g), nudge = (s2 === 'peek' || s2 === 'dodged' || s2 === 'boss') && !g.peek;
  if (Game.shows(g, 'look')) Object.keys(L.peeks).forEach(dir => {
    const on = g.peek === dir, bounce = nudge && dir === 'front' ? 1 + 0.06 * pulse(time, 9) : 1;
    iconButton(P, L.peeks[dir], pop(g.lookT) * bounce, { icon: dir, label: t('peek.' + dir), size: 36, color: on ? '#FFFFFF' : '#404E64', fill: on ? '#404E64' : COL.panel, stroke: '#404E64' });
  });
  if (!Game.shows(g, 'toggle')) return;
  const tg = L.toggle, phone = g.hands === 'phone';
  // 第一天：影子已经看得到、手机还在手上，大按钮变红跳动。以后不提示（影子可能是保洁阿姨）
  const alarm = g.lv.day === 1 && phone && !g.peek && Game.shadowLevel(g) > 0;
  const fill = alarm ? COL.coral : phone ? COL.blue : g.hands === 'keyboard' ? COL.teal : '#9CA3AF';
  if (app.ui.dragOverToggle) P.box(tg.x - 6, tg.y - 6, tg.w + 12, tg.h + 12, 34, null, COL.amber, 6);
  const sinceSafe = g.clock - g.hrLessonSafeAt;
  const lessonPulse = sinceSafe >= 0 && sinceSafe < 0.48 && g.hands === 'keyboard'
    ? 1 + 0.07 * Math.sin(Math.PI * sinceSafe / 0.48) : 1;
  iconButton(P, tg, lessonPulse * pop(g.toggleT) * (alarm ? 1 + 0.035 * pulse(time, 14) : 1), { icon: phone || g.hands === 'toKeyboard' ? 'work' : 'phone', label: t('hands.' + g.hands), size: 42, color: '#FFFFFF', fill });
}

// 第一天：工作时四周一圈绿（安全）；老板走到桌前看一眼，竖个大拇指就走
function drawDayOne(P, g, view) {
  if (g.hands !== 'keyboard' || g.peek) return;
  for (let i = 0; i < 4; i++) P.box(view.x + 6 + i * 9, view.y + 6 + i * 9, view.w - 12 - i * 18, view.h - 12 - i * 18, 24, null, 'rgba(92,170,130,' + (0.75 - i * 0.18) + ')', 9);
  const w = g.boss, here = w.phase === 'inspect' ? C.INSPECT_TIME - w.wait : -1, left = w.phase === 'return' && w.node === 3 ? Game.returnStep(w) - w.wait : -1;
  if (here < 0 && left < 0) return;
  const k = here >= 0 ? Math.min(1, here / 0.5) : Math.max(0, 1 - left / 0.7), e = k * (2 - k);
  if (e <= 0) return;
  const h = 1000, top = view.y + view.h - 560 * e;
  const pose = here >= 0 && here < 1 ? 2 : 0;   // 先低头打量，再笑
  drawSprite(P, 'boss', pose, 510, top + h * M.sprites.boss[pose].rel, h);
  if (here > 1 || (left >= 0 && k > 0.4)) bubble(P, 225, top + 40, 86 * (here >= 0 ? pop(here - 1) : 1) + 0.1, 'good');
}

function drawToasts(P, g, view) {
  g.toasts.forEach((t, i) => {
    const px = lang === 'zh' ? 28 : P.fit(t.text, 28, 650, true), w = P.measure(t.text, px, true) + 48;
    P.setAlpha(Math.min(1, t.t * 3));
    P.box(375 - w / 2, view.y + 40 + i * 70, w, 56, 28, 'rgba(40,40,46,0.88)');
    P.text(t.text, 375, view.y + 68 + i * 70, px, '#FFFFFF', 'center', true);
    P.setAlpha(1);
  });
}

function hintRect(h, L) {
  if (!h || !h.target) return null;
  if (h.target === 'toggle') return L.toggle;
  if (h.target === 'phone') return L.phone;
  return L.peeks[h.target] || null;
}

function drawHint(P, g, L, d, time, kbd) {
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
  const quiet = h.quiet || g.lv.day === 1;   // 无字的课：只用手势或键帽
  // 玩家在用键盘就画键帽，否则画手势。看的是输入方式，不是屏幕横竖
  const key = kbd && { front: '↑', side: '→', back: '←', toggle: t('keys.space'), phone: '↓' }[h.target];
  if (r) {
    P.setAlpha(0.5 + 0.5 * pulse(time));
    P.box(r.x - 8, r.y - 8, r.w + 16, r.h + 16, 30, null, COL.amber, 6);
    P.setAlpha(1);
    const onPhone = h.target === 'phone', hold = onPhone && g.act.input === 'hold';
    const rate = onPhone ? 4.5 : 1.2, ph = (time * rate) % 1, down = hold || ph < 0.5;
    const x = r.x + r.w * 0.5 + (onPhone ? 0 : Math.min(60, r.w * 0.18)), y = r.y + r.h * (onPhone ? 0.5 : 0.62);
    if (hold) { P.arc(x, y, 58, 0, Math.PI * 2, 'rgba(255,255,255,0.35)', 12); P.arc(x, y, 58, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ((time / g.act.roundTime) % 1), '#7FD8B4', 12); }
    if (key) {   // 键帽：按下去、弹起来
      const kw = Math.max(96, P.measure(key, 40, true) + 44), kh = 84, kx = r.x + r.w / 2 - kw / 2, ky = r.y + r.h / 2 - kh / 2, dy = down ? 6 : 0;
      P.box(kx, ky + 8, kw, kh, 16, COL.outline); P.box(kx, ky + dy, kw, kh, 16, '#FFFFFF', COL.outline, 4);
      P.text(key, kx + kw / 2, ky + kh / 2 + dy, 40, COL.ink, 'center', true);
    } else {
      if (down && !hold) { P.setAlpha(1 - ph * 2); P.circle(x, y, 18 + ph * 80, null, '#FFFFFF', 6); P.setAlpha(1); }
      drawHand(P, x, y, down);
    }
  }
  if (quiet) return;
  // 指向按钮时放在按钮上方；其他情况放在画面上部，不挡住正在看的人
  const by = (h.target === 'phone' || !r) ? L.view.y + 100 : L.ctrlTop - 110;
  const kb = key ? '\n' + t(h.target !== 'phone' ? 'kb.press' : g.act.input === 'tap' ? 'kb.tap' : 'kb.hold', { k: key }) : '';
  const n = (h.text + kb).split('\n').length;
  const bh = 40 + n * 46;
  P.box(50, by - bh / 2, 650, bh, 26, '#FFFFFF', COL.amber, 4);
  const longest = Math.max(...h.text.split('\n').map(line => P.measure(line, 32, true)));
  const size = Math.min(32, Math.floor(32 * 606 / longest));
  P.lines(h.text, 375, by - (kb ? 23 : 0), size, COL.ink, 'center', true, 46);
  if (kb) P.text(kb.trim(), 375, by + (n - 1) * 23, 28, COL.teal, 'center', true, 606);
}

function drawFalseAlarm(P, g, view) {
  if (g.peek) return;
  P.setAlpha(Math.min(1, g.falseAlarmT * 3));
  const bottom = view.y + view.h;
  if (portal !== 'wechat') {
    drawSprite(P, 'cleaner', 2, view.x + view.w - 170, bottom + 40, 560);
    bubble(P, view.x + view.w - 330, bottom - 470, 66, 'phone');
    P.setAlpha(1);
    return;
  }
  const m = M.e2, h = 600, w = h * m.w / m.h;
  P.image(m.src, view.x + view.w - w + 10, bottom - h, w, h);
  P.box(40, bottom - 510, 300, 90, 24, COL.panel, COL.outline, 3);
  P.poly([[330, bottom - 482], [372, bottom - 490], [330, bottom - 454]], '#FFFFFF');
  P.text(t('praise'), 190, bottom - 465, 36, COL.ink, 'center', true, cap(270));
  P.setAlpha(1);
}

// 停电：画面压暗，手机屏幕还亮着。刚停的一瞬间闪几下
function drawDark(P, g, L) {
  const v = L.view, age = g.t - g.dark.since;
  if (age < C.DARK_FLICKER && Math.floor(age / 0.1) % 2) return;
  if (g.peek || g.hands !== 'phone') { P.rect(v.x, v.y, v.w, v.h, 'rgba(14,16,30,' + (g.peek ? 0.55 : 0.4) + ')'); return; }
  const r = L.phone, c = 'rgba(14,16,30,0.68)', bottom = v.y + v.h;
  P.rect(v.x, v.y, v.w, r.y - v.y, c);
  P.rect(v.x, r.y, r.x - v.x, r.h, c);
  P.rect(r.x + r.w, r.y, v.x + v.w - r.x - r.w, r.h, c);
  P.rect(v.x, r.y + r.h, v.w, bottom - r.y - r.h, c);
}

function drawDebug(P, g, view) {
  const b = g.boss, c = g.cleaner, j = g.juan, hr = g.hr;
  const rows = [
    't ' + g.t.toFixed(1) + '  hands ' + g.hands + '  peek ' + g.peek + (g.frozen ? '  FROZEN' : ''),
    'boss ' + b.phase + ' n' + b.node + ' w' + b.wait.toFixed(1),
    c ? 'cleaner ' + c.phase + ' n' + c.node : '',
    hr ? 'hr ' + hr.phase + ' n' + hr.node : '',
    j ? 'juan ' + j.state + ' t' + j.t.toFixed(1) : '',
    g.dark ? 'dark ' + g.dark.on + ' ' + Game.darkLeft(g).toFixed(1) : '',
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
  mark([260, 210], t('who.you'), COL.teal);
  if (snap.cleaner) mark([[335, 34], [335, 73], [320, 103], [308, 128]][snap.cleaner.node], t('who.cleaner'), COL.blue);
  if (snap.juan) mark([448, 210], t('who.juan'), by === 'juan' ? COL.coral : COL.purple);
  if (snap.hr) mark(hr[snap.hr.node], t('mod.hr'), by === 'hr' ? COL.coral : COL.sub);
  mark(boss[snap.boss.node], t('who.boss'), by === 'boss' ? COL.coral : COL.sub);
}

// ---------- 被抓（E1 / E4 / E8） ----------
// 定格：谁看过来了、手机还在手上
export function drawCaughtFreeze(P, app, g, d) {
  const L = layoutFor(d, g.lv), T = app.caughtT, r = L.phone, k = Math.min(1, T / 0.25), e = k * (2 - k);
  const tx = P.tx;
  P.translate(0, 0); P.rect(0, 0, d.W, d.H, 'rgba(30,20,20,' + (0.42 * e) + ')'); P.translate(d.ox, 0);
  const cx = r.x + r.w / 2, top = L.view.y + 10, room = Math.max(260, r.y - L.view.y - 6);
  if (g.caught.by === 'boss') {
    const m = M.sprites.boss[3], h = room * e, w = room * m.w / m.h;
    for (const ox of [-34, 30]) P.poly([[375 + ox - 5, top + room * 0.46], [375 + ox + 5, top + room * 0.46], [cx + ox * 2.4 + 22, r.y + r.h * 0.42], [cx + ox * 2.4 - 22, r.y + r.h * 0.42]], 'rgba(226,75,74,' + (0.5 * e) + ')');
    P.image(m.src, 375 - w / 2, top + (room - h) * 0.4, w, room);
    if (T > 0.3) icon(P, 'angry', 375 + w * 0.5, top + 60, 110 * pop(T - 0.3) + 0.1);
  } else bubble(P, 375, top + room * 0.45, Math.min(120, room * 0.36) * e + 0.1, g.caught.by === 'hr' ? 'form' : 'docs');
  const b = 12 * pulse(T, 16);
  P.box(r.x - 14 - b, r.y - 14 - b, r.w + 28 + b * 2, r.h + 28 + b * 2, 44, null, '#E24B4A', 12);
  P.translate(tx, 0);
}
// 第一天：对错对比，代替地图。拿着手机 ✗ / 对着电脑 ✓
function drawRightWrong(P, t) {
  [['player', 0, 'no', COL.coral, 60], ['player', 1, 'yes', COL.teal, 385]].forEach(([n, i, ic, c, x], j) => {
    P.box(x, 668, 305, 392, 26, COL.panel, c, 8);
    const m = M.sprites[n][i], k = Math.min(250 / m.w, 300 / m.h);
    P.image(m.src, x + 152 - m.w * k / 2, 1040 - m.h * k, m.w * k, m.h * k);
    const s = 112 * pop(t - 0.35 - j * 0.4);
    if (s > 0) icon(P, ic, x + 252, 728, s);
  });
}
// ---------- 失败三格图（设计文档 5.2d）----------
// 第一格当时的情况，第二格错在哪（红框 ✗），第三格该怎么做（绿框 ✓）。一格一格弹出，不等弹完就能点"再来一次"
const LOOK_DIR = { boss: 'front', hr: 'back', juan: 'side' };
// 小格里的工位：桌子 + 拿着手机，可选桌上影子、屏幕反光、停电
function miniDesk(P, r, o = {}) {
  drawBg(P, 'b1', fitOf('b1', r), r);
  const sc = screenRect(r), src = M.videos && M.videos[1];
  if (!src || !drawImgCover(P, src, sc)) P.rect(sc.x, sc.y, sc.w, sc.h, '#F2B880');
  if (o.reflect && M['hr-reflection']) {
    const sp = M['hr-reflection'], w = sc.w * 0.62;
    P.setAlpha(0.85); P.image(sp.src, sc.x + sc.w * 0.34, sc.y + sc.h * 0.03, w, w * sp.h / sp.w); P.setAlpha(1);
  }
  drawBg(P, 'b1_hand', fitOf('b1_hand', r), r);
  if (o.shadow) drawDeskShadow(P, r, 0.6);
  if (o.dark) {
    const c = 'rgba(14,16,30,0.72)';
    P.rect(r.x, r.y, r.w, sc.y - r.y, c); P.rect(r.x, sc.y + sc.h, r.w, r.y + r.h - sc.y - sc.h, c);
    P.rect(r.x, sc.y, sc.x - r.x, sc.h, c); P.rect(sc.x + sc.w, sc.y, r.x + r.w - sc.x - sc.w, sc.h, c);
  }
}
// 小格里的同事：stare 看着你 / seat 在工作（从 B3 裁出他那一块）
function juanPic(P, r, state) {
  const b = M.b3, p = b && b.patches.stare;
  if (!p) { P.box(r.x, r.y, r.w, r.h, 12, '#D8D2C4'); return; }
  const ch = p.h, cw = ch * r.w / r.h, sx = p.x + p.w / 2 - cw / 2;
  if (state === 'stare') P.imageSub(p.src, sx - p.x, 0, cw, ch, r.x, r.y, r.w, r.h);
  else P.imageSub(b.src, sx, p.y, cw, ch, r.x, r.y, r.w, r.h);
}
function badge(P, r, name, y) {
  const cx = r.x + r.w / 2, cy = y == null ? r.y + r.h - 56 : y;
  P.box(cx - 46, cy - 46, 92, 92, 20, '#FFFFFF', COL.outline, 3);
  icon(P, name, cx, cy, 68);
}
function bigIcon(P, r, name, y) {
  const cx = r.x + r.w / 2, cy = y == null ? r.y + r.h / 2 : y, s = Math.min(r.w, r.h) * 0.62;
  P.box(cx - s / 2 - 14, cy - s / 2 - 14, s + 28, s + 28, 26, '#FFFFFF', COL.outline, 3);
  icon(P, name, cx, cy, s * (name === 'side' ? 1.1 : 0.85));
}
function causePanels(P, c) {
  const who = c.by === 'hr' ? 'hr' : c.by === 'juan' ? 'juan' : 'boss', look = LOOK_DIR[who];
  const person = r => who === 'juan' ? juanPic(P, r, 'stare') : drawSprite(P, who, 0, r.x + r.w / 2, r.y + r.h - 8, r.h * 0.9);
  const cue = r => who === 'juan' ? juanPic(P, r, 'stare') : miniDesk(P, r, who === 'boss' ? { shadow: true } : { reflect: true });
  const player = i => r => drawSprite(P, 'player', i, r.x + r.w / 2, r.y + r.h - 8, r.h * 0.78);
  switch (c.why) {
    case 'early':
      if (who === 'juan') return [r => juanPic(P, r, 'stare'), r => { juanPic(P, r, 'stare'); badge(P, r, 'phone'); }, r => { juanPic(P, r, 'seat'); badge(P, r, 'phone'); }];
      return [person, r => { drawSprite(P, who, 0, r.x + r.w / 2 + 34, r.y + r.h - 48, r.h * 0.76); drawSprite(P, 'player', 0, r.x + r.w / 2 - 26, r.y + r.h - 8, r.h * 0.58); }, r => {
        player(0)(r);
        icon(P, 'yes', r.x + r.w * 0.77, r.y + r.h * 0.22, Math.min(r.w, r.h) * 0.31);
      }];
    case 'late':   // 手机收到一半，圈没走满
      return [cue, r => {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        bigIcon(P, r, 'phone');
        P.arc(cx, cy, r.w * 0.47, 0, Math.PI * 2, 'rgba(71,58,53,0.18)', 12);
        P.arc(cx, cy, r.w * 0.47, -Math.PI / 2, Math.PI * 0.6, COL.coral, 12);
      }, r => { cue(r); badge(P, r, 'work'); }];
    case 'saw':
      return [r => { person(r); badge(P, r, look, r.y + 56); }, player(0), player(1)];
    case 'no-cue':
      if (c.cue === 'none') return [player(0), r => juanPic(P, r, 'stare'), r => bigIcon(P, r, 'side')];
      if (c.cue === 'dark') return [r => miniDesk(P, r, { dark: true }), person, r => bigIcon(P, r, 'front')];
      return [r => bigIcon(P, r, look === 'front' ? 'back' : 'front'), person, r => {
        badge(P, r, 'work', r.y + r.h * 0.3);
        P.poly([[r.x + r.w / 2 - 18, r.y + r.h * 0.5 - 6], [r.x + r.w / 2 + 18, r.y + r.h * 0.5 - 6], [r.x + r.w / 2, r.y + r.h * 0.5 + 16]], COL.sub);
        badge(P, r, look, r.y + r.h * 0.72);
      }];
    case 'no-look':
      return [cue, player(0), r => bigIcon(P, r, look)];
  }
  return null;
}
function drawCause(P, t, panels) {
  const W = 196, H = 380, y = 672;
  [COL.amber, COL.coral, COL.teal].forEach((c, j) => {
    const a = Math.min(1, Math.max(0, (t - j * 0.35) / 0.25));
    if (a <= 0) return;
    const x = 50 + j * (W + 31);
    P.setAlpha(a);
    if (j) P.poly([[x - 22, y + H / 2 - 14], [x - 8, y + H / 2], [x - 22, y + H / 2 + 14]], COL.panel);
    P.box(x, y, W, H, 24, COL.panel);
    panels[j]({ x: x + 10, y: y + 10, w: W - 20, h: H - 20 });
    P.box(x, y, W, H, 24, null, c, 7);
    const s = j ? 84 * pop(t - 0.35 - j * 0.35) : 0;
    if (s > 0) icon(P, j === 1 ? 'no' : 'yes', x + W - 34, y + 36, s);
    P.setAlpha(1);
  });
}
// 结算那行字：按原因换
function causeLine(c) {
  const who = c.by === 'hr' ? 'hr' : c.by === 'juan' ? 'juan' : 'boss';
  if (c.why === 'early' || c.why === 'late' || c.why === 'saw') return t('caught.' + c.why + '.' + who);
  if (c.why === 'no-cue') return t('caught.nocue.' + c.cue);
  if (c.why === 'no-look' && who !== 'juan') return t('caught.nolook.' + who);
  return null;
}
// The two illustrated pages share one atlas. Scores and hit regions stay live.
const ENDING_ART = portal === 'wechat' ? 'assets/office-endings.jpg' : 'assets/office-endings.webp';
function illustratedEnding(P, app, d, g, info, save) {
  if (!P.has(ENDING_ART)) return false;
  const caught = Boolean(g);
  const who = caught && g.caught.by;
  pageBg(P, d);
  // Phaser already scales the logical viewport. Keep one readable content column.
  P.translate(d.ox, blockTop(d));
  const crop = (sx, sy, sw, sh, x, y, w, h) => {
    const k = Math.min(w / sw, h / sh);
    return P.imageSub(ENDING_ART, sx, sy, sw, sh, x + (w - sw*k)/2, y + (h - sh*k)/2, sw*k, sh*k);
  };
  const hit = (id, x, y, w, h) => app.buttons.push({ id, rect: { x: P.tx + x, y: P.ty + y, w, h } });
  P.rect(0, 0, W, 1334, '#FFF0DC');
  if (caught) {
    if (who === 'hr' || who === 'juan') {
      const scene = M[who === 'hr' ? 'e4' : 'e8'];
      const visibleHeight = scene.w * 535 / W;
      P.imageSub(scene.src, 0, scene.h - visibleHeight, scene.w, visibleHeight, 0, 0, W, 535);

      const panels = causePanels(P, g.caught);
      if (panels) panels.forEach((paint, i) => {
        const x = 22 + i * 246;
        P.box(x, 698, 213, 220, 24, COL.panel, COL.outline, 3);
        paint({ x: x + 12, y: 710, w: 189, h: 196 });
      });
    } else {
      crop(630, 0, 624, 456, 0, 0, W, 535);

      for (let i = 0; i < 3; i++) {
        crop([647,854,1055][i], 692, 178, 215, 29 + i*239, 684, 213, 234);
        if (i < 2) P.text('›', 253 + i*239, 800, 36, COL.sub, 'center', true);
      }
    }
    P.text(t('ending.caught'), 375, 606, 76, COL.ink, 'center', true, 620);
    P.box(329, 659, 92, 7, 3, COL.coral);
    P.text(causeLine(g.caught) || t('caught.' + (who === 'hr' || who === 'juan' ? who : 'boss') + '.why'), 375, 945, 25, COL.ink, 'center', true, 695);
  } else {
    if (info.result === 'win') {
      crop(0, 0, 625, 483, 0, 0, W, 580);
      P.text(info.allClear ? t('res.all', {n: LEVELS.length}) : t('ending.win'), 375, 646, 80, COL.ink, 'center', true, 690);
    }
    else {
      drawImgCover(P, M.e7.src, { x: 0, y: 0, w: W, h: 580 });
      P.box(14, 545, 722, 150, 62, COL.panel);
      P.text(t('res.lazy'), 375, 625, 52, COL.ink, 'center', true, 660);
    }
    for (let i = 0; i < 3; i++) {
      if (i < info.stars) crop(173, 656, 90, 88, 210 + i * 115, 706, 97, 94);
      else starShape(P, 258 + i * 115, 753, 45, '#E9D9B9', COL.line);
    }
  }
  const y = caught ? 976 : 826;
  const score = Math.floor(caught ? g.moyu : info.moyu);
  const target = caught ? g.lv.target : info.target;
  P.box(27, y, 696, 119, 33, '#FFF2DF', '#DFBE9E', 4);
  crop(44, 793, 101, 92, 42, y + 12, 104, 95);
  P.text(t('ending.score', {n: score}), 164, y + 40, 36, COL.ink, 'left', true, 248);
  P.box(161, y + 76, 240, 24, 12, '#ECD8C2', COL.outline, 3);
  const fill = Math.min(1, score / Math.max(1, target)) * 232;
  if (fill > 2) P.box(165, y + 80, fill, 16, Math.min(8, fill / 2), '#A3B56D');
  P.line(436, y + 16, 436, y + 102, '#DCBEA3', 3);
  crop(401, 807, 66, 66, 465, y + 23, 72, 72);
  P.text('+' + (caught ? 0 : info.coins), 548, y + 59, 49, COL.coral, 'left', true, 155);
  if (!caught) {
    P.box(27, 969, 696, 142, 36, '#ECE5C9');
    crop(40, 943, 153, 136, 39, 975, 144, 128);
    P.text(t('res.rest', {day: info.levelName, n: info.minutes}), 199, 1011, 32, COL.ink, 'left', true, 492);
    const pay = !FEATURES.salary ? t('res.stats', { n: info.closeCalls, m: info.falseAlarms }) : save.salary > 0 ? t('res.pay', {n: info.income.toFixed(1)}) : t('res.askPay');
    P.text(pay, 199, 1066, 26, COL.coral, 'left', true, 495);
    if (FEATURES.salary && !save.salary) hit('salary', 189, 1035, 520, 69);
  }
  const base = 1130 + Math.max(0, d.H - d.safeBottom - P.ty - 1334);
  button(P, app, 'menu', {x: 24, y: base + 12, w: 120, h: 112}, t('calendar'), {fill: COL.panel, color: COL.ink, size: 28});
  const retry = caught || !info.hasNext;
  const offer = FEATURES.rewardedRevive && (caught ? !g.reviveUsed : info.coins > 0 && !info.coinsDoubled);
  const actionWidth = offer ? 262 : 545;
  button(P, app, retry ? 'retry' : 'next', {x: 160, y: base + 12, w: actionWidth, h: 112},
    t(retry ? 'ending.retry' : 'res.next'), {fill: retry ? COL.coral : COL.teal, size: offer ? 35 : 50});
  if (offer) {
    button(P, app, caught ? 'revive' : 'doubleCoins', {x: 443, y: base + 12, w: actionWidth, h: 112},
      caught ? t('caught.revive') : t('ending.double'), {fill: COL.amber, size: 31});
  }
  if (caught && !g.reviveUsed && !FEATURES.rewardedRevive) {
    P.text(t('caught.revive') + ' · ' + t('caught.once'), 375, base + 170, 24, COL.sub, 'center', true, 620);
    hit('revive', 60, base + 146, 630, 56);
  } else if (!caught) {
    const actions = info.hasNext ? [['retry', t('res.again')], ['copy', t('res.copy')]] : [['copy', t('res.copy')]];
    const available = actions.filter(([id]) => id !== 'copy' || FEATURES.copy);
    available.forEach(([id, label], i) => {
      const x = available.length === 1 ? 375 : 233 + i * 284;
      P.text(label, x, base + 170, 25, COL.sub, 'center', true, 246);
      hit(id, x - 125, base + 146, 250, 56);
    });
  }
  P.translate(0, 0);
  return true;
}

export function drawCaught(P, app, g, d) {
  if (illustratedEnding(P, app, d, g, null, null)) return;
  const tx = P.tx;
  P.translate(0, 0);
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  const [img, line, why] = {
    hr: ['e4', t('caught.hr'), t('caught.hr.why')],
    juan: ['e8', t('caught.juan'), t('caught.juan.why')],
  }[g.caught.by] || ['e1', t('caught.boss'), t('caught.boss.why')];
  drawImgCover(P, M[img].src, { x: 9, y: 0, w: 732, h: 575 });
  P.box(24, 490, 702, 104, 48, COL.coral, COL.outline, 4);
  P.text(line, 375, 542, lang === 'zh' && line.length > 10 ? 34 : 40, COL.panel, 'center', true, cap(650));
  // 第一天：除了"拿回太早"，还是对错两格
  const c = g.caught, panels = (g.lv.day !== 1 || c.why === 'early') && causePanels(P, c), sub = panels && causeLine(c);
  P.text(sub || why, 375, 633, 33, COL.ink, 'center', true, cap(690));
  if (panels) drawCause(P, app.caughtT - 1.1, panels);
  else if (g.lv.day === 1) drawRightWrong(P, app.caughtT - 1.1); else drawCaughtMap(P, g.caught);
  if (FEATURES.rewardedRevive) {
    const again = { fill: COL.coral, size: 38 };
    if (g.reviveUsed) button(P, app, 'retry', { x: 60, y: 1086, w: 630, h: 116 }, t('caught.retry'), again);
    else {
      button(P, app, 'retry', { x: 60, y: 1086, w: 305, h: 116 }, t('caught.retry'), again);
      button(P, app, 'revive', { x: 385, y: 1086, w: 305, h: 116 }, '', { fill: COL.amber });
      P.box(397, 1100, 88, 88, 18, COL.panel);
      P.text('🎬', 441, 1144, 58, '#FFFFFF', 'center');
      P.lines(t('caught.revive'), 588, 1144, 34, '#FFFFFF', 'center', true, 42, 176);
    }
    button(P, app, 'menu', { x: 60, y: 1226, w: 630, h: 84 }, t('calendar'), { fill: COL.panel, color: COL.ink, size: 30 });
    P.translate(tx, 0);
    return;
  }
  if (!g.reviveUsed) {
    button(P, app, 'revive', { x: 60, y: 1086, w: 630, h: 96 }, t('caught.revive'), { fill: COL.amber, size: 32 });
    P.text(t('caught.once'), 375, 1198, 20, COL.sub, 'center');
  }
  button(P, app, 'retry', { x: 60, y: 1222, w: 300, h: 88 }, t('caught.retry'), { fill: COL.coral, color: COL.panel, size: 30 });
  button(P, app, 'menu', { x: 390, y: 1222, w: 300, h: 88 }, t('calendar'), { fill: COL.panel, color: COL.ink, size: 30 });
  P.translate(tx, 0);
}

// ---------- 封面（S3） ----------
export function drawCover(P, app, d, time) {
  fullRect(P, d, COL.bg);
  drawImgCover(P, M.s3.src, { x: 0, y: 0, w: d.W, h: d.H });
  if (FEATURES.sidePanels && d.ox > 60) {   // 宽屏：竖图完整放中间，后面是压暗的放大图
    P.rect(0, 0, d.W, d.H, 'rgba(50,38,34,0.55)');
    const iw = Math.max(798, d.H * M.s3.w / M.s3.h);
    drawImgCover(P, M.s3.src, { x: (d.W - iw) / 2, y: 0, w: iw, h: d.H });
  }
  P.translate(d.ox, 0);
  const tY = d.safeTop + Math.max(150, d.H * 0.14);
  // 白色描边的大标题：先画一圈白字，再画正文
  [[-5, 0], [5, 0], [0, -5], [0, 5], [-4, -4], [4, 4], [-4, 4], [4, -4]].forEach(o =>
    P.text(t('title'), 375 + o[0], tY + o[1], 110, '#FFFFFF', 'center', true, cap(690)));
  P.text(t('title'), 375, tY, 110, COL.ink, 'center', true, cap(690));
  const by = d.H - d.safeBottom - 164;
  button(P, null, 'cover', {x: 175, y: by, w: 400, h: 92}, t('cover.start'), {fill: COL.coral, size: 42});
  P.setAlpha(1);
  P.translate(0, 0);
  app.buttons.push({ id: 'cover', rect: { x: 0, y: 0, w: d.W, h: d.H } });
}

// ---------- 日历 ----------
export function drawMenu(P, app, save, d) {
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  P.text(t('title'), 375, 190, 92, COL.ink, 'center', true, cap(660));
  P.text(t('menu.coins', { n: save.coins }), 375, 335, 30, COL.amber, 'center', true);
  const pages = Math.ceil(LEVELS.length / DAYS_PER_PAGE), first = app.page * DAYS_PER_PAGE;
  P.text(t('menu.week', { n: app.page + 1, a: first + 1, b: Math.min(LEVELS.length, first + DAYS_PER_PAGE) }), 375, 275, 30, COL.sub, 'center');
  const days = LEVELS.slice(first, first + DAYS_PER_PAGE).map((lv, i) => ({ name: lv.name, idx: first + i }));
  days.forEach((dd, i) => {
    const c = i % 3, r = Math.floor(i / 3);
    const rect = { x: 45 + c * 230, y: 400 + r * 250, w: 200, h: 220 };
    const open = dd.idx < save.unlocked;
    P.box(rect.x + 2, rect.y + 5, rect.w, rect.h, 12, COL.line);
    P.box(rect.x, rect.y, rect.w, rect.h, 12, open ? COL.panel : '#E9DDCD', open ? COL.ink : COL.line, open ? 3 : 2);
    for (const offset of [42, 158]) {
      P.box(rect.x + offset - 5, rect.y - 9, 10, 23, 5, COL.sub);
    }
    P.line(rect.x + 15, rect.y + 109, rect.x + rect.w - 15, rect.y + 109, COL.line, 2);
    P.text(dd.name, rect.x + rect.w / 2, rect.y + 70, lang === 'zh' && dd.name.length <= 3 ? 44 : 36, open ? COL.ink : COL.faint, 'center', true, cap(rect.w - 24));
    if (!open) P.text(t('menu.locked'), rect.x + rect.w / 2, rect.y + 150, 26, COL.faint, 'center', false, cap(rect.w - 24));
    else {
      const st = save.stars[dd.idx + 1] || 0;
      P.text('★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st), rect.x + rect.w / 2, rect.y + 145, 36, COL.amber, 'center');
      if (!save.cleared[dd.idx + 1]) {
        if (lang === 'zh') P.text(t('menu.new'), rect.x + rect.w - 30, rect.y + 30, 24, COL.coral, 'center', true);
        else P.text(t('menu.new'), rect.x + rect.w / 2, rect.y + 192, 24, COL.coral, 'center', true, rect.w - 24);
      }
      app.buttons.push({ id: 'day:' + dd.idx, rect: { x: rect.x + P.tx, y: rect.y + P.ty, w: rect.w, h: rect.h } });
    }
  });
  // 翻周。后面的周没解锁也能翻过去看
  const arrow = (id, x, label, on) => {
    if (on) button(P, app, id, { x, y: 940, w: 200, h: 90 }, label, { fill: COL.panel, color: COL.ink, size: 30 });
    else { P.box(x, 940, 200, 90, 18, '#E9DDCD', COL.line, 2); P.text(label, x + 100, 985, 30, COL.faint, 'center', true, cap(180)); }
  };
  arrow('page:-1', 45, t('menu.prev'), app.page > 0);
  arrow('page:1', 505, t('menu.next'), app.page < pages - 1);
  if (C.SHOW_RANK) button(P, app, 'rank', { x: 45, y: 1044, w: 660, h: 70 }, t('menu.rank'), { fill: COL.panel, color: COL.ink });
  button(P, app, 'settings', { x: 275, y: 940, w: 200, h: 90 }, t('menu.settings'), { fill: COL.panel, color: COL.ink });
  P.lines(t('menu.help'), 375, 1170, 26, COL.sub, 'center', false, 0, cap(690));
  P.translate(0, 0);
}

export function drawSettings(P, app, save, d) {
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  P.text(t('settings.title'), 375, 174, 64, COL.ink, 'center', true);
  const rows = [
    ...(FEATURES.salary ? [['salary', t('settings.salary') + (save.salary ? '  ¥' + save.salary : '')]] : []),
    ['sound', t('settings.sound', { v: t(save.sound ? 'settings.on' : 'settings.off') })],
  ];
  if (langs.length > 1) rows.push(['language', t('settings.lang', { v: langName(lang) })]);
  rows.push(['reset', t(app.resetAsk > 0 ? 'settings.resetSure' : 'settings.reset')]);
  rows.forEach(([id, label], i) => button(P, app, id, { x: 100, y: 300 + 130 * i, w: 550, h: 94 }, label, { fill: COL.panel, color: COL.ink }));
  button(P, app, 'menu', { x: 100, y: 1030, w: 550, h: 102 }, t('back'), { fill: COL.teal });
  if (VERSION) P.text('v' + VERSION, 375, 1180, 26, COL.faint, 'center');
  P.translate(0, 0);
}

// ---------- 战绩榜 ----------
export function drawRank(P, app, save, d) {
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  P.text(t('rank.title'), 375, 120, 64, COL.ink, 'center', true);
  P.text(t('rank.total', { n: bestTotal(save, LEVELS.slice(0, 6).map(lv => lv.day)) }), 375, 200, 30, COL.amber, 'center', true);

  // 选哪一天
  LEVELS.slice(0, 6).forEach((lv, i) => {
    const r = { x: 45 + i * 112, y: 248, w: 100, h: 72 };
    const open = i < save.unlocked, on = i === app.rankDay;
    P.box(r.x, r.y, r.w, r.h, 14, on ? COL.teal : open ? COL.panel : '#E9DDCD', on || open ? COL.outline : COL.line, 3);
    P.text(lv.name, r.x + r.w / 2, r.y + r.h / 2, 28, on ? '#FFFFFF' : open ? COL.ink : COL.faint, 'center', true);
    if (open) app.buttons.push({ id: 'rank:' + i, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
  });

  const box = { x: 45, y: 344, w: 660, h: 730 }, top = box.y + 64, rowH = 65;
  P.box(box.x, box.y, box.w, box.h, 20, COL.panel, COL.outline, 3);
  const cols = [105, 235, 365, 510, 640];
  ['no', 'score', 'stars', 'act', 'date'].forEach((k, i) => P.text(t('rank.' + k), cols[i], box.y + 34, 24, COL.sub, 'center'));
  P.line(box.x + 20, top, box.x + box.w - 20, top, COL.line, 2);
  const day = LEVELS[app.rankDay].day, list = dayRecords(save, day);
  if (!list.length) P.lines(t('rank.empty'), 375, box.y + box.h / 2, 32, COL.sub, 'center');
  list.forEach((rec, i) => {
    const cy = top + rowH * i + rowH / 2 + 2, first = i < 3;
    if (app.lastRecord && app.lastRecord.day === day && app.lastRecord.rank === i + 1) P.box(box.x + 12, cy - 28, box.w - 24, 56, 12, '#FBE3BE');
    if (first) P.circle(cols[0], cy, 22, [COL.amber, COL.faint, COL.coral][i]);
    P.text(String(i + 1), cols[0], cy, 28, first ? '#FFFFFF' : COL.sub, 'center', true);
    P.text(String(rec.score), cols[1], cy, 34, COL.ink, 'center', true);
    P.text('★★★'.slice(0, rec.stars) + '☆☆☆'.slice(0, 3 - rec.stars), cols[2], cy, 28, COL.amber, 'center');
    P.text(ACTIVITIES[rec.act] ? ACTIVITIES[rec.act].name : '', cols[3], cy, 26, COL.ink, 'center');
    const when = new Date(rec.time);
    P.text((when.getMonth() + 1) + '/' + when.getDate(), cols[4], cy, 26, COL.sub, 'center');
  });
  button(P, app, 'menu', { x: 100, y: 1106, w: 550, h: 102 }, t('back'), { fill: COL.teal });
  P.text(t('rank.local'), 375, 1256, 24, COL.sub, 'center');
  P.translate(0, 0);
}

// 路线坐标以地图左上角为原点，按 680 × 510 的显示尺寸标定。
const briefingRoutes = {
  boss: [[280, 107], [280, 147], [340, 147], [340, 181]],
  cleaner: [[425, 107], [425, 147], [392, 147], [392, 166]],
  juan: [[512, 252], [396, 252]],
  hr: [[90, 441], [340, 441], [340, 350]],
};

function drawOfficeBriefing(P, lv) {
  const x = 35, y = 216;
  if (!P.image(OFFICE_MAP, x, y, 680, 510)) {
    drawMap(P, 50, y + 50, 1, { lv, boss: { node: 0 } }, lv.newRoute);
    return;
  }
  // 第 7 天起：把当天加难的人的路线都画出来
  for (const who of lv.mods || [lv.newRoute]) {
    const route = briefingRoutes[who];
    if (!route) continue;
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
  pill(P, t('map.office'), x + 278, y + 58, 23, COL.ink, COL.panel, COL.line, x + 4, x + 676);
  pill(P, t('map.desk'), x + 245, y + 234, 23, COL.teal, COL.panel, COL.line, x + 4, x + 676);
  if (lv.newRoute === 'cleaner') pill(P, t('map.pantry'), x + 425, y + 58, 23, COL.ink, COL.panel, COL.line, x + 4, x + 676);
  if (lv.juan) pill(P, t('map.next'), x + 583, y + 197, 23, COL.ink, COL.panel, COL.line, x + 4, x + 676);
  if (lv.hr) pill(P, t('map.back'), x + 76, y + 394, 23, COL.ink, COL.panel, COL.line, x + 4, x + 676);
}

// 保洁那天的说明卡（代替地图）：左边小、淡：老板 → 电脑（学过的）；右边大、绿框：保洁（头顶 ♪）→ 手机 ✓。
// 不画影子，不提前说破
function drawCleanerCard(P) {
  const arrow = (x, y) => P.poly([[x - 16, y - 20], [x + 14, y], [x - 16, y + 20]], COL.sub);
  P.setAlpha(0.6);
  P.box(45, 330, 250, 330, 26, COL.panel, COL.line, 4);
  drawSprite(P, 'boss', 0, 120, 620, 250);
  arrow(198, 470);
  P.box(212, 428, 70, 84, 16, '#FFFFFF', COL.line, 3); icon(P, 'work', 247, 470, 56);
  P.setAlpha(1);
  P.box(315, 236, 390, 480, 30, '#E9F6EF', COL.teal, 8);
  drawSprite(P, 'cleaner', 0, 435, 680, 400);
  bubble(P, 435, 300, 44, 'note');
  arrow(562, 470);
  P.box(582, 410, 106, 120, 22, '#FFFFFF', COL.teal, 4); icon(P, 'phone', 635, 470, 86);
  icon(P, 'yes', 680, 410, 70);
}

// 第 7 天起的说明页：四个事件一排，今天加难的标红
function drawMods(P, lv) {
  const keys = Object.keys(MODS), w = 152, gap = 12, x0 = 375 - (keys.length * w + (keys.length - 1) * gap) / 2;
  keys.forEach((k, i) => {
    const on = lv.mods.includes(k), x = x0 + i * (w + gap);
    P.box(x, 738, w, 50, 16, on ? COL.coral : '#EFE4D2', on ? COL.outline : COL.line, on ? 3 : 2);
    P.text(MODS[k].name + (on ? ' ↑' : ''), x + w / 2, 763, 26, on ? '#FFFFFF' : COL.sub, 'center', true, cap(w - 12));
  });
  const text = lv.day === LEVELS.length ? t('mods.last') : t('mods.today', { list: lv.mods.length === Object.keys(MODS).length ? t('mods.all') : lv.mods.map(k => (lang === 'zh' ? MODS[k].tag : MODS[k].name)).join(t('list.sep')) });
  const size = Math.min(28, Math.floor(28 * 670 / P.measure(text, 28, true)));
  P.text(text, 375, 812, size, COL.coral, 'center', true);
}

// ---------- 开场 ----------
export function drawIntro(P, app, lv, activity, d, replayTutorial) {
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  P.imageSub(M.b1.src, 0, 0, M.b1.w, 380, 0, 0, 750, 260);
  P.box(18, 200, 714, 1095, 26, COL.panel, COL.line, 3);
  button(P, app, 'menu', { x: 30, y: 36, w: 130, h: 70 }, t('back'), { fill: COL.panel, color: COL.ink, size: 28, stroke: COL.line });
  P.box(186, 37, 500, 150, 18, COL.panel, COL.outline, 3);
  for (const x of [240, 436, 632]) P.box(x, 24, 12, 30, 6, COL.sub);
  P.text(lv.name, 435, 88, 56, COL.ink, 'center', true, cap(460));
  P.text(t('intro.goal', { n: lv.target }), 435, 149, 29, COL.teal, 'center', true, cap(460));
  if (lv.lesson === 2) drawCleanerCard(P); else drawOfficeBriefing(P, lv);
  if (lv.mods) drawMods(P, lv);
  // 说明文字太长时自动缩小字号
  const widest = Math.max.apply(null, lv.intro.split('\n').map(l => P.measure(l, 28)));
  if (lv.lesson === 2) P.text(lv.intro, 375, 790, 40, COL.teal, 'center', true, cap(660));   // 说明卡下面一行短句
  else P.lines(lv.intro, 375, lv.mods ? 846 : 800, Math.min(28, Math.floor(28 * 680 / widest)), COL.ink, 'center');
  if (lv.activities.length > 1) {
    P.text(t('intro.how'), 375, 890, 28, COL.sub, 'center', false, cap(640));
    const n = lv.activities.length, cw = (630 - 20 * (n - 1)) / n;
    lv.activities.forEach((id, i) => {
      const a = ACTIVITIES[id];
      const r = { x: 60 + i * (cw + 20), y: 920, w: cw, h: 130 };
      const on = activity === id;
      P.box(r.x, r.y, r.w, r.h, 24, on ? '#E1F5EE' : COL.panel, on ? COL.teal : COL.line, on ? 4 : 2);
      P.text(a.name, r.x + r.w / 2, r.y + 45, n > 2 ? 30 : 34, on ? COL.teal : COL.ink, 'center', true, cap(cw - 16));
      P.lines(a.desc, r.x + r.w / 2, r.y + 95, lang === 'zh' ? (n > 2 ? 17 : 20) : 22, COL.sub, 'center', false, lang === 'zh' ? 0 : 26, cap(cw - 16));
      app.buttons.push({ id: 'act:' + id, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
    });
  }
  if (replayTutorial) {
    button(P, app, 'tutorial', { x: 220, y: 1064, w: 310, h: 64 }, t('intro.tutorial'), { fill: COL.panel, color: COL.ink, size: 27 });
  }
  button(P, app, 'start', { x: 60, y: 1150, w: 630, h: 120 }, t('intro.start'), { fill: COL.teal, size: 44 });
  P.translate(0, 0);
}

// ---------- 成就感：当场拿星、躲过老板的大字，结算的星星和彩纸 ----------
function starShape(P, x, y, r, fill, edge) {
  const pts = k => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + Math.PI * i / 5, q = (i % 2 ? 0.45 : 1) * r * k; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; });
  P.poly(pts(1.18), edge); P.poly(pts(1), fill);
}
// 弹一下：从小到大略微过头再回来
const pop = t => (t <= 0 ? 0 : t < 0.16 ? t / 0.16 * 1.25 : t < 0.3 ? 1.25 - (t - 0.16) / 0.14 * 0.25 : 1);
const CONFETTI = ['#F0B347', '#E2725B', '#5FA58A', '#5C82B5', '#A58BC0'];
function confetti(P, cx, cy, t, n, power) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + Math.sin(i * 12.9) * 1.25, v = power * (0.45 + 0.55 * Math.abs(Math.sin(i * 78.2)));
    const s = 8 + (i % 4) * 3, spin = Math.abs(Math.sin(t * 9 + i));
    P.rect(cx + Math.cos(a) * v * t, cy + Math.sin(a) * v * t + 620 * t * t, s, s * (0.3 + 0.7 * spin), CONFETTI[i % CONFETTI.length]);
  }
}
function bigText(P, str, x, y, px, color, maxW) {
  const size = P.fit(str, px, maxW, true);
  [[-4, 0], [4, 0], [0, -4], [0, 4], [-3, -3], [3, 3], [-3, 3], [3, -3]].forEach(o => P.text(str, x + o[0], y + o[1], size, '#FFFFFF', 'center', true));
  P.text(str, x, y, size, color, 'center', true);
}
function drawCheer(P, c, view) {
  if (!c) return;
  const cy = view.y + view.h * 0.4, end = Math.min(1, (1.7 - c.t) * 4);
  P.setAlpha(end);
  confetti(P, 375, cy, c.t, 26 + c.stars * 10, 620);
  for (let i = 0; i < c.stars; i++) {
    const r = 46 * pop(c.t - i * 0.1);
    if (r > 0) starShape(P, 375 + (i - (c.stars - 1) / 2) * 120, cy - 84, r, '#F0B347', '#FFFFFF');
  }
  if (c.t > 0.08) bigText(P, c.text, 375, cy + (c.stars ? 10 : -20), 64, c.stars ? COL.amber : COL.teal, 680);
  P.setAlpha(1);
}

// ---------- 结算（E3 / E7） ----------
export function drawResult(P, app, info, save, d, time) {
  if (illustratedEnding(P, app, d, null, info, save)) return;
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  const win = info.result === 'win';
  drawImgCover(P, M[win ? 'e3' : 'e7'].src, { x: 9, y: 14, w: 732, h: 470 });
  P.box(9, 422, 732, 186, 54, COL.panel);
  P.text(win ? (info.allClear ? t('res.all', { n: LEVELS.length }) : t('res.win')) : t('res.lazy'), 375, 468, win ? (info.allClear ? 60 : 80) : 48, win ? COL.ink : COL.coral, 'center', true, cap(690));
  const st = info.stars;
  const age = time - (info.at || 0);
  [0, 1, 2].forEach(i => {
    starShape(P, 275 + i * 100, 552, 32, COL.bg, COL.line);
    const r = i < st ? 40 * pop(age - 0.25 - i * 0.3) : 0;
    if (r > 0) starShape(P, 275 + i * 100, 552, r, '#F0B347', COL.outline);
  });
  P.text(t('res.score', { n: Math.floor(info.moyu), max: info.target }), 375, 635, 32, COL.ink, 'center', true, cap(660));

  // 收益卡
  const card = { x: 60, y: 680, w: 630, h: 250 };
  P.box(card.x, card.y, card.w, card.h, 36, COL.panel, COL.line, 3);
  P.text(t('res.rest', { day: info.levelName, n: info.minutes }), 375, card.y + (FEATURES.salary ? 80 : 88), FEATURES.salary ? 36 : 42, COL.ink, 'center', true, cap(560));
  if (!FEATURES.salary) { /* Poki 没有月薪 */ }
  else if (save.salary > 0) P.text(t('res.pay', { n: info.income.toFixed(1) }), 375, card.y + 140, 48, COL.coral, 'center', true);
  else button(P, app, 'salary', { x: 120, y: card.y + 110, w: 510, h: 62 }, t('res.askPay'), { fill: '#FFF4E0', color: '#B45309', size: 28, radius: 18 });
  if (FEATURES.salary) P.text(t('res.stats', { n: info.closeCalls, m: info.falseAlarms }) + (info.revived ? t('res.revived') : ''), 375, card.y + 210, 24, COL.sub, 'center');
  else P.lines(t('res.stats', { n: info.closeCalls, m: info.falseAlarms }), 375, card.y + 180, 28, COL.sub, 'center', false, 40, cap(590));
  P.text(win ? t('res.coins', { n: info.coins }) + (C.SHOW_RANK && info.rank ? t('res.rank', { n: info.rank }) : '') : t('res.noCoins'), 375, 965, 28, win ? COL.amber : COL.sub, 'center', true, cap(690));

  if (info.hasNext) {
    button(P, app, 'next', { x: 60, y: 1010, w: 630, h: 110 }, t('res.next'), { fill: COL.teal, size: 42 });
    button(P, app, 'retry', { x: 60, y: 1140, w: 300, h: 90 }, t('res.again'), { fill: COL.panel, color: COL.ink, size: 30, stroke: COL.line });
    if (FEATURES.copy) button(P, app, 'copy', { x: 255, y: 1248, w: 240, h: 64 }, t('res.copy'), { fill: COL.panel, color: COL.ink, size: 26, stroke: COL.line });
  } else {
    button(P, app, 'retry', { x: 60, y: 1010, w: 630, h: 110 }, t('res.again'), { fill: COL.teal, size: 42 });
    if (FEATURES.copy) button(P, app, 'copy', { x: 60, y: 1140, w: 300, h: 90 }, t('res.copy'), { fill: COL.panel, color: COL.ink, size: 30, stroke: COL.line });
  }
  const wideMenu = !FEATURES.copy && !info.hasNext;
  button(P, app, 'menu', { x: wideMenu ? 60 : 390, y: 1140, w: wideMenu ? 630 : 300, h: 90 }, t('calendar'), { fill: COL.panel, color: COL.ink, size: 30, stroke: COL.line });
  if (win && age < 2.4) { P.setAlpha(Math.min(1, (2.4 - age) * 2)); confetti(P, 375, 520, age, 60, 900); P.setAlpha(1); }
  P.translate(0, 0);
}

// ---------- 覆盖层 ----------
export function drawPause(P, app, d) {
  fullRect(P, d, 'rgba(0,0,0,0.5)');
  const cy = d.H / 2;
  P.translate(d.ox, Math.round(cy - 650));
  P.box(115, 437, 520, 440, 38, COL.outline);
  P.box(115, 430, 520, 440, 38, COL.panel, COL.outline, 4);
  P.text(t('pause.title'), 375, 500, 48, COL.ink, 'center', true);
  button(P, app, 'resume', { x: 165, y: 560, w: 420, h: 100 }, t('pause.resume'), { fill: COL.teal, size: 38 });
  button(P, app, 'quit', { x: 165, y: 690, w: 420, h: 100 }, t('calendar'), { fill: COL.panel, color: COL.ink, size: 34, stroke: COL.line });
  P.text(t('pause.auto'), 375, 830, 22, COL.sub, 'center', false, cap(480));
  P.translate(0, 0);
}

export function drawCountdown(P, n, d) {
  fullRect(P, d, 'rgba(0,0,0,0.35)');
  P.circle(d.W / 2, d.H / 2, 110, 'rgba(255,255,255,0.92)');
  P.text(String(n), d.W / 2, d.H / 2 + 4, 120, COL.ink, 'center', true);
}

export function drawLoading(P, d, progress) {
  fullRect(P, d, COL.bg);
  P.text(t('title'), d.W / 2, d.H / 2 - 60, 72, COL.ink, 'center', true, cap(690));
  P.box(d.W / 2 - 200, d.H / 2 + 20, 400, 20, 10, '#E2DCCF');
  if (progress > 0) P.box(d.W / 2 - 200, d.H / 2 + 20, Math.max(20, 400 * progress), 20, 10, COL.teal);
}
