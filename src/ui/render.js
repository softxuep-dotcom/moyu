import { catalog, itemById, recommend, decorPath, petVideos } from '../logic/decor.js';
import { portal, FEATURES, VERSION, rewardedAvailable } from '../platform.js';
import { t, num, lang, langs, langName } from '../text/index.js';
// 熬到六点 —— 画面（Phaser 版）
// 每帧按当前状态把整屏重画一遍（见 engine/painter.js）。坐标：x 在 750 宽的内容列里，y 是屏幕坐标。
import { CONFIG as C, LEVELS, MODS, DAYS_PER_PAGE, ACTIVITIES, VIDEOS, KEY_LABEL } from '../logic/config.js';
import { Game } from '../logic/game.js';
import { dayRecords, bestTotal } from '../logic/records.js';
import M from '../assets-manifest.json';
import UI from '../ui-manifest.json';
import { BASE_W as W, playLayout, blockTop, bgFit } from '../engine/layout.js';

export const COL = {
  bg: '#FDEEDB', ink: '#503326', sub: '#705D54', faint: '#796D62', line: '#C6A27E',
  teal: '#68783D', coral: '#B34F37', amber: '#A46124', blue: '#455974', purple: '#796780',
  panel: '#FFF5E2', outline: '#503326',
};

// 统一的 UI 风格（照结算页效果图）：奶油底、浅卡片加一道底边、按钮深色描边加厚度
const CREAM = '#FDEEDB', CARD = '#FEEFDC', CARD_EDGE = '#E8CFB0';
const BTN = { green: '#7C9A4B', red: '#C9604A', gold: '#E2A23B', grey: '#B9A792', light: CARD };
const TITLE_INK = '#5A3A2C';
const OFFICE_MAP = portal === 'wechat' ? 'assets/office-map.jpg' : 'assets/office-map.webp';

// 所有要加载的图（键就是路径）。firstDay：只要第一天用得到的（Poki 新玩家先加载这些，其余进游戏后再补）
export function allImagePaths(firstDay = false) {
  const out = [OFFICE_MAP, REACTIONS];
  out.push(ENDING_ICONS);

  if (firstDay) {
    ['b1', 'b1_hand', 'b2', 'b2_open', 'e1', 'e3_full', 'desk-shadow'].forEach(k => out.push(M[k].src));
    M.videos.slice(0, 3).forEach(s => out.push(s));
    M.sprites.boss.concat(M.sprites.player.slice(0, 2)).forEach(s => out.push(s.src));
    out.push(UI.src, CONTROL_ICONS);
    return out;
  }
  ['b1', 'b1_hand', 'b2', 'b2_open', 'b3', 'b4', 'b4_open', 'b4_face', 'e1', 'e2', 'e3', 'e3_full', 'e4', 'e7', 'e8', 's3', 'desk-shadow', 'hr-reflection']
    .forEach(k => M[k] && out.push(M[k].src));
  (M.videos || []).forEach(s => out.push(s));
  out.push(...catalog.filter(i => !i.color).map(i => decorPath(i.id)), ...['cat-2','fan-2','lucky-2','cake','tea-sign'].map(decorPath), ...petVideos,...catalog.filter(i=>i.slot==='case').map(i=>casePath(i.id)),'assets/tea-chair.jpg');
  (M.games || []).forEach(s => out.push(s));
  ['boss', 'cleaner', 'hr'].forEach(n => M.sprites[n].forEach(s => out.push(s.src)));   // 画面里只画这三种人
  M.sprites.player.slice(0, 2).forEach(s => out.push(s.src));
  out.push(M.sprites.juan[0].src);   // 开局亮主角时用同事的上半身
  out.push(UI.src, CONTROL_ICONS);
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
const REACTIONS = 'assets/reactions.png';
const reactionCells = { relief: 0, gamepad: 1, playing: 2, typing: 3 };
function reactionIcon(P, name, cx, cy, size) {
  const cell = reactionCells[name], side = 224;
  if (P.imageSub(REACTIONS, cell % 2 * side, Math.floor(cell / 2) * side, side, side,
    cx - size / 2, cy - size / 2, size, size)) return;
  controlIcon(P, name === 'typing' ? 'work' : name === 'relief' ? 'front' : 'phone', cx, cy, size);
}

// 图标（tools/build_ui.py 出的图集），size 是长边
function icon(P, name, cx, cy, size) {
  if (CONTROL_FRAMES[name]) return controlIcon(P, name, cx, cy, size);
  const [x, y, w, h] = UI[name], k = size / Math.max(w, h);
  return P.imageSub(UI.src, x, y, w, h, cx - w * k / 2, cy - h * k / 2, w * k, h * k);
}
// 图标整个放进 bw×bh 的框里（宽图标如"看旁边"按宽算，高的按高算）
function iconFit(P, name, cx, cy, bw, bh) {
  if (CONTROL_FRAMES[name]) return controlIcon(P, name, cx, cy, Math.min(bw, bh));
  const [, , w, h] = UI[name];
  return icon(P, name, cx, cy, Math.min(bw * Math.max(w, h) / w, bh * Math.max(w, h) / h));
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
// ---------- 小动画（只动样子，点击区不动；用 P.push / P.pop 绕中心缩放、旋转）----------
// 带字的东西不要转（文字不跟着转，见 painter.js），用左右抖、弹一下；星星、图标这种纯图形可以转
// 来回抖、越抖越小：age 从 0 开始，dur 秒后停
export const shake = (age, amp, dur, freq = 46) => (age < 0 || age > dur ? 0 : amp * Math.sin(age * freq) * (1 - age / dur));
// 心跳：每 period 秒"咚咚"两下，返回缩放（叫人点的主按钮）
function beat(time, period = 1.8) {
  const p = time % period, b = x => (x > 0 && x < 0.16 ? Math.sin(x / 0.16 * Math.PI) : 0);
  return 1 + 0.05 * b(p) + 0.03 * b(p - 0.22);
}
// 隔一阵晃一下：每 period 秒开头半秒左右摇。返回角度（给图形）或像素（amp 给像素就是左右挪，给带字的角标）
const wiggle = (time, period = 3, amp = 0.16) => { const w = time % period; return w < 0.5 ? amp * Math.sin(w * 38) * (1 - w / 0.5) : 0; };
// 标题从上面掉下来，落地压扁再弹回：[下落偏移, 横向缩放, 纵向缩放]
function landing(age, from = 220) {
  if (age < 0) return [-from, 1, 1];
  if (age < 0.2) { const k = age / 0.2; return [-from * (1 - k * k), 0.92, 1.1]; }
  const q = Math.exp(-(age - 0.2) * 7) * Math.cos((age - 0.2) * 22) * 0.2;
  return [0, 1 + q, 1 - q];
}
// 一组东西放大缩小 / 转一下；k 是 1、角度是 0 就不用变换
function around(P, cx, cy, sx, sy, rot, draw) {
  const on = sx !== 1 || sy !== 1 || rot;
  if (on) P.push(cx, cy, sx, sy, rot || 0);
  draw();
  if (on) P.pop();
}
// 宽屏的整页背景：两侧淡淡的办公室，中间一列保持纯色好读
function pageBg(P, d) {
  fullRect(P, d, COL.bg);
  P.translate(0, 0);
}
function fullRect(P, d, color) {
  const tx = P.tx, ty = P.ty;
  P.translate(0, 0); P.rect(0, 0, d.W, d.H, color); P.translate(tx, ty);
}
// 老代码传的颜色映射到统一的按钮色
const FILL_MAP = { [COL.teal]: BTN.green, [COL.coral]: BTN.red, [COL.panel]: BTN.light, [COL.sub]: BTN.grey };
// 统一按钮：深色描边 + 底下一层厚度；按下去整块沉下去、颜色压暗一点。label 以 "●" 开头 = 价格，画成金币图标加数字
// 看广告的小图标：白色小电视 + 播放三角（代替 🎬 emoji，各平台 emoji 长得不一样）
function adIcon(P, x, y, s, tint) {
  P.box(x, y + s * 0.14, s, s * 0.74, s * 0.2, '#FFFFFF', COL.outline, 3);
  P.poly([[x + s * 0.4, y + s * 0.32], [x + s * 0.4, y + s * 0.7], [x + s * 0.72, y + s * 0.51]], tint || BTN.gold);
}
function button(P, app, id, r, label, opts) {
  opts = opts || {};
  const pressed = !!(app && app.pressedId === id) || !!opts.pressed;
  const no = app && app.deny && app.deny.id === id ? shake(app.time - app.deny.at, 12, 0.4) : 0, hit = r;   // 点了不行（钱不够）：抖一抖
  if (no) r = { x: r.x + no, y: r.y, w: r.w, h: r.h };
  const fill = FILL_MAP[opts.fill] || opts.fill || BTN.green, light = fill === BTN.light;
  const radius = opts.radius || Math.min(58, r.h / 2), depth = opts.depth != null ? opts.depth : Math.max(5, Math.min(9, Math.round(r.h / 13)));
  const dy = pressed ? depth - 1 : 0, y = r.y + dy;
  P.box(r.x, r.y + depth, r.w, r.h, radius, COL.outline);
  P.box(r.x, y, r.w, r.h, radius, fill, COL.outline, 3);
  P.box(r.x + 6, y + 5, r.w - 12, r.h - 11, Math.max(2, radius - 5), null, light ? 'rgba(255,255,255,0.8)' : 'rgba(255,241,202,0.5)', 2);
  if (pressed) P.box(r.x, y, r.w, r.h, radius, 'rgba(60,30,20,0.14)');
  const color = opts.color || (light ? COL.ink : '#FFFFFF');
  let size = opts.size || 34, coin = false;
  if (label.startsWith('●')) { coin = true; label = label.replace(/^●\s*/, ''); }
  const lead = coin || opts.ad;   // 字前面带一个图标：休息币，或看广告的小电视
  const cs = lead ? size * 1.25 : 0, gap = lead ? size * 0.3 : 0;
  const width = Math.max(...label.split('\n').map(line => P.measure(line, size, true))) + cs + gap;
  const fit = Math.min(size, Math.floor(size * (r.w - 44) / Math.max(width, 1)));   // 左右各留 22，长的外文不贴边
  const cx = r.x + r.w / 2, cy = y + r.h / 2;
  if (lead) {
    const k = fit / size, tw = P.measure(label, fit, true), left = cx - (tw + (cs + gap) * k) / 2;
    if (coin) endingIcon(P, 'coin', left, cy - cs * k / 2, cs * k, cs * k); else adIcon(P, left, cy - cs * k / 2, cs * k, fill);
    P.text(label, left + (cs + gap) * k, cy, fit, color, 'left', true);
  } else P.lines(label, cx, cy, fit, color, 'center', true);
  if (app) app.buttons.push({ id, btn: true, rect: { x: hit.x + P.tx, y: hit.y + P.ty, w: hit.w, h: hit.h + depth } });
}
// 卡片：浅色底 + 一道底边。点得动的卡片传 app/id，按下去沉一下
function card(P, r, o = {}) {
  const depth = o.depth != null ? o.depth : 6, rad = o.radius || 30, dy = o.pressed ? depth - 1 : 0;
  P.box(r.x, r.y + depth, r.w, r.h, rad, o.edge || CARD_EDGE);
  P.box(r.x, r.y + dy, r.w, r.h, rad, o.fill || CARD, o.stroke || CARD_EDGE, o.lw || 3);
  return dy;
}
function cardButton(P, app, id, r, o = {}) {
  const pressed = app.pressedId === id, dy = card(P, r, Object.assign({}, o, { pressed }));
  app.buttons.push({ id, btn: true, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h + 6 } });
  return dy;
}
// 金币 + 数字
function coinText(P, n, x, y, px, color, align) {
  const cs = px * 1.15, tw = P.measure(String(n), px, true), w = cs + px * 0.25 + tw;
  const left = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  endingIcon(P, 'coin', left, y - cs / 2, cs, cs);
  P.text(String(n), left + cs + px * 0.25, y, px, color, 'left', true);
  return w;
}
// 页面大标题（和结算页"下班啦"一个字体感觉）
function pageTitle(P, str, y, px, maxW) {
  px = P.fit(str, px, maxW || 640, true);
  P.text(str, 375, y, px, TITLE_INK, 'center', true, 0, TITLE_INK, Math.max(2, Math.round(px / 26)));
}
// 分段开关（休息方式、工位分类）
function segmented(P, app, r, items, cur, idOf, labelOf, dot) {
  card(P, r, { fill: '#F3E2C8', radius: r.h / 2, depth: 0 });
  const w = r.w / items.length;
  items.forEach((it, i) => {
    const s = { x: r.x + i * w + 6, y: r.y + 6, w: w - 12, h: r.h - 12 };
    if (it === cur) button(P, app, idOf(it), s, labelOf(it), { fill: BTN.green, size: Math.round(r.h * 0.38), depth: 4 });
    else {
      const pressed = app.pressedId === idOf(it);
      if (pressed) P.box(s.x, s.y, s.w, s.h, s.h / 2, 'rgba(60,30,20,0.10)');
      P.text(labelOf(it), s.x + s.w / 2, s.y + s.h / 2, Math.round(r.h * 0.36), COL.sub, 'center', true, s.w - 16);
      app.buttons.push({ id: idOf(it), btn: true, rect: { x: r.x + i * w + P.tx, y: r.y + P.ty, w, h: r.h } });
    }
    if (dot && dot(it, i)) P.circle(r.x + (i + 1) * w - 16, r.y + 12, 9, COL.coral, '#FFFFFF', 2);
  });
}
// 没有自己画按下效果的点击区（日历图标、整张卡片之类）：按下时盖一层浅影
export function drawPressed(P, app) {
  const b = app.pressedId && [...app.buttons].reverse().find(x => x.id === app.pressedId);
  if (!b || b.btn) return;
  P.translate(0, 0);
  P.box(b.rect.x, b.rect.y, b.rect.w, b.rect.h, 24, 'rgba(60,30,20,0.13)');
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
  // 画面按原图比例靠下对齐。短屏只裁去桌面上沿，触控区域跟随实际手机。
  const h = Math.max(860, L.view.h);
  L.sceneView = { ...L.view, y: L.ctrlTop - h, h };
  L.phone = screenRect(L.sceneView);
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
  if (withBg) deskObjects(P,g.equip,f.x(0),f.y(0),M.b1.w*f.s,M.b1.deskBottom*f.s,g.clock);
  const r = screenRect(view);
  r.y += off;
  drawScreenContent(P, g, r);
  paintPhoneLayers(P,g.equip || {},{x:f.sx,y:0,w:f.visW,h:M.b1.h},
    {x:view.x,y:view.y+off,w:view.w,h:view.h});

}

const casePath = id => 'assets/case-' + id + '.png';
const phoneFrame = {x:294,y:457,w:505,h:789};
const wholeDesk = {x:0,y:0,w:M.b1.w,h:M.b1.h};

// Clip all layers in the same coordinates so shop close-ups match the live phone.
function phoneLayer(P,key,rect,crop,view) {
  const size = P.texSize(key);
  if (!size) return;
  const left = Math.max(rect.x,crop.x), top = Math.max(rect.y,crop.y);
  const w = Math.min(rect.x+rect.w,crop.x+crop.w)-left;
  const h = Math.min(rect.y+rect.h,crop.y+crop.h)-top;
  if (w<=0 || h<=0) return;
  P.imageSub(key,(left-rect.x)*size.w/rect.w,(top-rect.y)*size.h/rect.h,
    w*size.w/rect.w,h*size.h/rect.h,view.x+(left-crop.x)*view.w/crop.w,
    view.y+(top-crop.y)*view.h/crop.h,w*view.w/crop.w,h*view.h/crop.h);
}
function paintPhoneLayers(P,eq,crop,view) {
  if (eq.charm === 'ears') phoneLayer(P,decorPath('ears'),{x:438,y:355,w:215,h:215},crop,view);
  phoneLayer(P,M.b1_hand.src,wholeDesk,crop,view);
  if (eq.case) phoneLayer(P,casePath(eq.case),phoneFrame,crop,view);
  if (eq.charm === 'paw') phoneLayer(P,decorPath('paw'),{x:764,y:1136,w:103,h:103},crop,view);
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
    const pool = g.lv.day >= 10 ? [...petVideos,...M.videos] : M.videos;
    const src = pool[(g.contentIndex + (g.petOffset || 0)) % pool.length];
    if (!src || !drawImgCover(P, src, r)) {
      const v = VIDEOS[g.contentIndex % VIDEOS.length];
      P.rect(r.x, r.y, r.w, r.h, v.color);
      P.lines(v.title, r.x + r.w / 2, r.y + r.h * 0.45, 30, COL.ink, 'center', true);
    }
    const n = Game.tapsPerSecond(g), rate = ((g.act.perSec || 0) + n * g.act.perTap) * (g.dare || 1);   // 自动涨的 + 这一秒点出来的，再乘胆量倍率
    freshPill(P, r, (g.newClipAt === g.contentIndex ? t('menu.new')+' · ' : '') + t('fresh.rate', { n: num(rate, rate < 1 ? 2 : 1) }), n > 0, null);
  }
  drawPops(P, g, r);
  drawReflection(P, g, r);
  drawDare(P, g, r);
}

// 倍率留在左上，右边给 HR 反光。看清保洁后用绿色表示安全。
const DARE_COL = { 2: '#F59E3B', 3: '#E8483A' };
function drawDare(P, g, r) {
  const m = g.dare || 1;
  const safe = Game.cleanerSafe(g);
  if ((!safe && m <= 1) || g.state !== 'play' || g.hands !== 'phone') return;
  const col = safe ? '#55AD79' : g.rush ? '#F6C445' : DARE_COL[m] || DARE_COL[3];
  const k = pulse(g.clock, safe ? 5 : m >= 3 ? 16 : 9);
  P.setAlpha(0.55 + 0.45 * k);
  P.box(r.x - 2, r.y - 2, r.w + 4, r.h + 4, 24, null, col, 10);
  P.box(r.x + 8, r.y + 8, r.w - 16, r.h - 16, 18, null, col, 4);
  P.setAlpha(1);
  if (safe) {
    P.box(r.x + 14, r.y + 14, r.w - 28, r.h - 28, 18, null, 'rgba(154,255,195,0.48)', 10);
    icon(P, 'note', r.x + r.w - 50, r.y + 58 - 9 * k, 62);
  }
  if (m <= 1) return;
  if (m >= 3 && !safe) for (let i = 0; i < 10; i++) {
    const ph = (g.clock * 0.8 + i / 10) % 1, left = i % 2 === 0;
    const x = (left ? r.x + 6 : r.x + r.w - 6) + Math.sin(g.clock * 5 + i) * 10, y = r.y + r.h * (1 - ph);
    P.setAlpha(1 - ph); P.circle(x, y, 7 * (1 - ph) + 2, i % 3 ? '#FFC24A' : '#FFF1B8'); P.setAlpha(1);
  }
  const bx = r.x + 62, by = r.y + 64, sc = 1 + 0.09 * k;
  around(P, bx, by, sc, sc, 0, () => {
    P.circle(bx, by + 4, 46, COL.outline);
    P.circle(bx, by, 46, col, '#FFFFFF', 4);
    P.text('×' + m, bx, by, 44, '#FFFFFF', 'center', true);
  });
}

// 千钧一发：画面压暗、四周一圈红，上面亮出是谁（不写字）。大按钮在 drawControls 里跳
function drawSlow(P, g, L, time) {
  const v = L.view, k = pulse(time, 14);
  P.rect(v.x, v.y, v.w, v.h, 'rgba(12,10,20,0.32)');
  for (let i = 0; i < 5; i++) P.box(v.x + 4 + i * 11, v.y + 4 + i * 11, v.w - 8 - i * 22, v.h - 8 - i * 22, 26, null, 'rgba(225,55,40,' + ((0.8 - i * 0.15) * (0.6 + 0.4 * k)) + ')', 11);
  const s = 150 * Math.min(1, pop(g.slow.t * 1.6) + 0.01);
  face(P, g.slow.who, v.x + v.w / 2, v.y + 150, s * (1 + 0.06 * k));
}
// 下班冲刺：四周一圈金色、上面不停撒彩纸
function drawRush(P, g, L, time) {
  const v = L.view, k = pulse(time, 10);
  for (let i = 0; i < 3; i++) P.box(v.x + 4 + i * 10, v.y + 4 + i * 10, v.w - 8 - i * 20, v.h - 8 - i * 20, 26, null, 'rgba(246,196,69,' + ((0.85 - i * 0.25) * (0.6 + 0.4 * k)) + ')', 9);
  for (let j = 0; j < 3; j++) confetti(P, v.x + v.w * (0.2 + 0.3 * j), v.y - 30, (g.rush.t + j * 0.37) % 1.1, 14, 260);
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
const BAR = { x: 44, dy: 88, w: 434, h: 32 };
const barTip = g => BAR.x + Math.max(BAR.h / 2, BAR.w * Math.min(1, g.moyu / g.lv.stars[2]));
// 从手机飞到进度条的心：让人看出来进度条是这样涨的
function drawFlies(P, g, L) {
  if (g.hands !== 'phone' || g.peek) return;
  const r = L.phone, tx = barTip(g), ty = L.hudY + BAR.dy + BAR.h / 2;
  for (const p of g.pops) {
    const boost = g.dare >= 3;
    const k = Math.min(1, p.t / (boost ? 0.39 : 0.55));
    if (k >= 1) continue;
    const e = k * k * (3 - 2 * k), x0 = r.x + r.w * (p.round ? 0.5 : 0.27) + Math.sin(p.k * 2.4) * 30, y0 = r.y + r.h * 0.6;
    const n = p.round ? 5 : boost ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const arc = Math.sin(k * Math.PI) * (54 + (i - (n - 1) / 2) * 46);
      heart(P, x0 + (tx - x0) * e - arc, y0 + (ty - y0) * e, p.round || boost ? 21 : 15 + (p.k % 3) * 2);
    }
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

// 第一次看到反光时闪一下。提示与看身后按钮使用同一段动画。
function reflectionFlash(g) {
  const age = g.clock - g.reflectionHintAt;
  return age >= 0 && age < 0.85 && !g.peek && !g.slow && g.hands === 'phone' && g.hr.phase === 'out'
    && Game.reflectLevel(g) > 0 ? Math.sin(Math.PI * age / 0.85) : 0;
}
// 从原图的透明轮廓生成一次冷白描边，不额外带一张图进微信包。
function reflectionRim(P, sprite, x, y, w, h) {
  const key = 'hr-reflection-rim', pad = 5, width = 180, height = 240;
  if (!P.has(key)) {
    if (!P.has(sprite.src)) return;
    const tex = P.scene.textures.createCanvas(key, width + pad * 2, height + pad * 2);
    const ctx = tex.getContext(), src = P.scene.textures.get(sprite.src).getSourceImage();
    for (let a = 0; a < 8; a++) {
      const angle = a * Math.PI / 4;
      ctx.drawImage(src, pad + Math.round(4 * Math.cos(angle)), pad + Math.round(4 * Math.sin(angle)), width, height);
    }
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#C2F6FF';
    ctx.fillRect(0, 0, width + pad * 2, height + pad * 2);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(src, pad, pad, width, height);
    ctx.globalCompositeOperation = 'source-over';
    tex.refresh();
  }
  const inset = w / width * pad;
  P.image(key, x - inset, y - inset, w + inset * 2, h + inset * 2);
}
function drawReflection(P, g, r) {
  const lvl = Game.reflectLevel(g);
  if (lvl <= 0) return;
  const flash = reflectionFlash(g);
  const w = r.w * 0.51;
  const sprite = M['hr-reflection'];
  const x = r.x + r.w * 0.44, y = r.y + r.h * 0.03, h = w * sprite.h / sprite.w;
  P.setAlpha(Math.min(1, lvl + 0.3 + 0.5 * flash));
  reflectionRim(P, sprite, x, y, w, h);
  P.setAlpha(Math.min(1, lvl + 0.13 + 0.27 * flash));
  P.image(sprite.src, x, y, w, h);
  P.setAlpha(1);
  // 高光靠着倒影外缘，避开脸和左侧倍率。
  P.setAlpha(0.6 + 0.4 * flash);
  const glint = 9 + 12 * flash;
  P.line(x + 8 - glint, y + h * 0.32, x + 8 + glint, y + h * 0.32, '#DAF6FF', 5);
  P.line(x + 8, y + h * 0.32 - glint, x + 8, y + h * 0.32 + glint, '#FFFFFF', 5);
  P.setAlpha(1);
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

function drawFront(P, g, view, visible) {
  const f = fitOf('b2', view);
  if (!drawBg(P, 'b2', f, view)) { missing(P, view, 'B2'); return; }
  // 只把开门图里门的那一块贴上来，拼出只开左门 / 只开右门 / 都开
  const patch = r => P.imageSub(M.b2_open.src, r.x, r.y, r.w, r.h, f.x(r.x), f.y(r.y), r.w * f.s, r.h * f.s);
  if (g.tea?.active || g.boss.node >= 1) patch(M.b2.doorL);
  if (g.cleaner && g.cleaner.node >= 1) patch(M.b2.doorR);

  if (g.tea?.active) {
    const door = M.b2.doorL;
    P.image(decorPath('tea-sign'),f.x(door.x+door.w*.14),f.y(door.y+door.h*.32),door.w*.78*f.s,door.w*.78*f.s);
  }
  const list = [];
  for (const w of g.walkers) {
    const p = w.node > 0 && ARTPOS_IMG[w.kind] && ARTPOS_IMG[w.kind][w.node];
    if (p) list.push({ kind: w.kind, p, pose: artPose(w), side: Game.lookSide(g, w) });
  }
  list.sort((a, b) => a.p[1] - b.p[1]).forEach(it => {
    const x = f.x(it.p[0]), y = f.y(it.p[1]), h = it.p[2] * f.s;
    // 东张西望：人左右翻过来，往那边挪一点
    if (it.side) around(P, x + it.side * h * 0.04, y - h / 2, -it.side, 1, 0, () => drawSprite(P, it.kind, it.pose, x + it.side * h * 0.04, y, h));
    else drawSprite(P, it.kind, it.pose, x, y, h);
  });
  // 保洁阿姨无害：头顶一个音符
  const cl = g.cleaner && g.cleaner.node > 0 && ARTPOS_IMG.cleaner && ARTPOS_IMG.cleaner[g.cleaner.node];
  if (cl) { const r = Math.max(30, cl[2] * f.s * 0.1); bubble(P, f.x(cl[0]), Math.max(visible.y + r + 8, f.y(cl[1]) - cl[2] * f.s - r * 1.2), r, 'note'); }
  // 显示器那一条重新盖上：站到桌前的人，下半身在显示器后面
  const my = M.b2.monitorTop;
  P.imageSub(M.b2.src, f.sx, my, f.visW, M.b2.h - my, view.x, f.y(my), view.w, (M.b2.h - my) * f.s);
}

// ---------- 看旁边（B3）：底图 + 只换同事那一块 ----------
function drawSide(P, g, view) {
  if (g.tea?.active && drawImgCover(P,'assets/tea-chair.jpg',view)) return;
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
function drawBack(P, g, view, visible) {
  const f = fitOf('b4', view);
  if (!drawBg(P, 'b4', f, view)) { missing(P, view, 'B4'); return; }
  const d = M.b4.door;
  if (g.hr && g.hr.node >= 1) P.imageSub(M.b4_open.src, d.x, d.y, d.w, d.h, f.x(d.x), f.y(d.y), d.w * f.s, d.h * f.s);
  const w = g.hr;
  if (w && w.node > 0) {
    const p = BACKPOS_IMG[w.node], side = Game.lookSide(g, w), x = f.x(p[0]) + side * p[2] * f.s * 0.04;
    if (side) around(P, x, f.y(p[1]) - p[2] * f.s / 2, -side, 1, 0, () => drawSprite(P, 'hr', hrPose(w), x, f.y(p[1]), p[2] * f.s));
    else drawSprite(P, 'hr', hrPose(w), x, f.y(p[1]), p[2] * f.s);
    const r = Math.max(30, p[2] * f.s * 0.08);
    bubble(P, f.x(p[0]), Math.max(visible.y + r + 8, f.y(p[1]) - p[2] * f.s - r), r, 'form');
  }
  drawBg(P, 'b4_face', fitOf('b4_face', view), view); // 小王的脸在最前面，挡住身后的 HR
  // 前置摄像头取景框：四角压暗 + 圆角边框
  P.image('vignette', visible.x, visible.y, visible.w, visible.h);
  P.box(visible.x + 14, visible.y + 14, visible.w - 28, visible.h - 28, 36, null, 'rgba(255,255,255,0.7)', 3);
  P.circle(52, visible.y + 50, 9, '#E24B4A');
  P.text(t('cam'), 70, visible.y + 51, 20, '#FFFFFF', 'left', true);
}

// ---------- 周边预兆 ----------
// 桌面上的人影（像定调效果图那样投在 B1 桌面上），坐标写在原布局里再换算
function drawDeskShadow(P, view, lvl, dx, visibleTop) {
  const f = fitOf('b1', view);
  const bottom = f.y(M.b1.deskBottom), room = Math.max(0, bottom - visibleTop - 4);
  // 短屏裁掉了桌面上沿，影子也要随可见桌面缩小，保住头和肩。
  const full = (310 + lvl * 155) * f.s;
  const h = full * Math.min(1, room / (M.b1.deskBottom * f.s));
  const w = Math.min(full * 1.55, h * 1.9);
  P.setAlpha(lvl);
  P.image(M['desk-shadow'].src, f.x(M.b1.w / 2) + dx - w / 2, bottom - h, w, h);
  P.setAlpha(1);
}

function drawPeripheral(P, g, view, onDesk, visibleTop) {
  const lvl = Game.shadowLevel(g);
  // 影子一直跟着脚步轻轻晃；近处停住时晃得大，像在张望（2026-12-08 用户：影子晃来晃去也有压力）
  const sway = g.walkers.some(w => w.kind !== 'hr' && Game.stalling(w)) ? Math.sin(g.t * 3.2) * 38 : Math.sin(g.t * 5.5) * 9;
  if (lvl > 0 && onDesk) drawDeskShadow(P, view, lvl, sway, visibleTop);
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
  const { view, sceneView } = L;
  fullRect(P, d, COL.bg);
  P.translate(d.ox, 0);

  if (g.peek === 'front') drawFront(P, g, sceneView, view);
  else if (g.peek === 'side') drawSide(P, g, sceneView);
  else if (g.peek === 'back') drawBack(P, g, sceneView, view);
  else {
    if (g.hands === 'phone') drawPhone(P, g, sceneView, 0, true);
    else {
      drawWorkSurface(P,app,g.equip || {},view);
      const p = g.handsDur ? 1 - g.handsT / g.handsDur : 1;
      if (g.hands === 'toKeyboard') drawPhone(P, g, sceneView, p * (sceneView.h + 40), false);
      if (g.hands === 'toPhone') drawPhone(P, g, sceneView, (1 - p) * (sceneView.h + 40), false);
    }
    drawPeripheral(P, g, g.hands === 'phone' ? sceneView : view, g.hands === 'phone', view.y);
  }
  if (g.lv.day === 1) drawDayOne(P, g, view);
  if (Game.isDark(g)) drawDark(P, g, L);
  if (g.falseAlarmT > 0) drawFalseAlarm(P, g, view);
  if (g.rush && g.state === 'play') drawRush(P, g, L, time);
  if (g.slow && !g.slow.saved && g.state === 'play') drawSlow(P, g, L, time);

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
  if (g.tea?.active) {
    const x = view.x+54,y=view.y+56;
    P.circle(x,y,42,COL.panel); P.image(decorPath('cake'),x-32,y-32,64,64);
    P.arc(x,y,39,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.max(.001,(20-g.t+g.tea.start)/20),COL.teal,7);
  }
  const cheering = g.state === 'play' && (!g.slow || g.slow.saved) && !g.peek && app.cheer;
  if (!cheering?.icon) drawToasts(P, g, view);
  // 长按提示与开场头像共用上方空位。有人靠近时，优先留出影子和反光。
  const phoneHint = g.hint?.target === 'phone' && !g.tut;
  if (g.state === 'play' && (!phoneHint || (app.opening == null && !g.slow && !cheering
      && !Game.shadowLevel(g) && !Game.reflectLevel(g) && !g.toasts.length))) drawHint(P, g, L, d, time, app.kbd);
  if (cheering) drawCheer(P, cheering, view);
  if (app.debug) drawDebug(P, g, view);
  P.translate(0, 0);
}

function drawHUD(P, app, g, L) {
  const y0 = L.hudY;
  const mins = C.START_MINUTES + Math.floor(g.t / Game.daySeconds(g) * C.GAME_MINUTES);
  const hh = Math.floor(mins / 60), mm = mins % 60;
  const day = g.lv.name + '  ' + hh + ':' + String(mm).padStart(2, '0');
  card(P, { x: 16, y: y0 + 5, w: 718, h: 132 }, { fill: '#FFF7E8', stroke: COL.outline, radius: 32, depth: 5 });
  P.text(day, 42, y0 + 44, 37, COL.ink, 'left', true, 268);
  const dark = Game.isDark(g);
  const label = dark ? t('hud.dark', { n: Math.ceil(Game.darkLeft(g)) }) : t('hud.off');
  P.text(label, 598, y0 + 44, 28, dark ? COL.coral : COL.sub, 'right', true, 275);
  const pz = L.pause, pd = app.pressedId === 'pause' ? 4 : 0;
  P.box(pz.x, pz.y + 5, pz.w, pz.h, 20, COL.outline);
  P.box(pz.x, pz.y + pd, pz.w, pz.h, 20, '#F2C894', COL.outline, 3);
  P.box(pz.x + 28, pz.y + 15 + pd, 10, 30, 3, COL.ink);
  P.box(pz.x + 46, pz.y + 15 + pd, 10, 30, 3, COL.ink);
  app.buttons.push({ id: 'pause', rect: { x: pz.x + P.tx, y: pz.y, w: pz.w, h: pz.h } });

  const bx = BAR.x, by = y0 + BAR.dy, bw = BAR.w, bh = BAR.h;
  const bump = g.gainT < 0.22 ? 1 - g.gainT / 0.22 : 0;   // 刚涨分：进度条亮一下、数字跳一下
  const maxV = g.lv.stars[2];
  if (bump > 0) { P.setAlpha(bump); P.box(bx - 5, by - 5, bw + 10, bh + 10, 17, '#F6C768'); P.setAlpha(1); }
  P.box(bx, by, bw, bh, bh / 2, '#F0DFC8', '#845838', 3);
  const fr = Math.min(1, g.moyu / maxV);
  // 按住打小游戏：这一局快要到手的分先画成浅色，松手就没了
  if (g.holding && g.round > 0) {
    const ghost = Math.min(1, (g.moyu + g.act.roundGain * g.round / g.act.roundTime) / maxV);
    P.box(bx + 4, by + 4, Math.max(bh - 8, (bw - 8) * ghost), bh - 8, 12, '#EBC48A');
  }
  if (fr > 0) {
    const fill = Math.max(bh - 8, (bw - 8) * fr);
    P.box(bx + 4, by + 4, fill, bh - 8, 12, g.moyu >= g.lv.target ? '#8EA754' : '#F5AB3A');
    P.box(bx + 10, by + 7, fill - 12, 5, 2, 'rgba(255,255,255,0.54)');
  }
  if (bump > 0) P.circle(barTip(g), by + bh / 2, 9 + 6 * bump, '#FFFFFF', '#D89226', 3);
  g.lv.stars.forEach((v, i) => {
    const x = bx + bw * (v / maxV);
    // 星线上的星：够了就变金色并弹一下（第三颗到了直接过关）
    const got = g.moyu >= v;
    const k = got && app.cheer?.stars === i + 1 ? 1 + 0.35 * Math.max(0, 1 - app.cheer.t / 0.35) : 1;
    starShape(P, x, by + bh / 2, 23 * k, got ? '#FFCF42' : '#FFFAEC', got ? '#9D561E' : '#A0805B');
  });
  // 显示到下一颗星还差多少
  const next = g.lv.stars.find(v => g.moyu < v) || maxV;
  P.text(t('hud.score', { n: num(Math.floor(g.moyu * 10 + 1e-6) / 10, 1), max: next }), 713, by + bh / 2, bump > 0.4 ? 32 : 30, bump > 0.4 ? COL.amber : COL.ink, 'right', true, 198);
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
  const keys = Game.shows(g, 'look') ? [[KEY_LABEL.front, t('peek.front')]] : [];
  if (g.lv.peeks.includes('side')) keys.push([KEY_LABEL.side, t('peek.side')]);
  if (g.lv.peeks.includes('back')) keys.push([KEY_LABEL.back, t('peek.back')]);
  if (Game.shows(g, 'toggle')) keys.push([t('keys.space'), t('keys.toggle')]);
  keys.push([KEY_LABEL.phone, t(g.act.input === 'hold' ? 'keys.hold' : 'keys.use')], [t('keys.esc'), t('keys.pause')]);
  panel(lx, t('keys.title'), keys, ([k, label], x, cy) => {
    P.box(x + 30, cy - 36, 140, 72, 16, '#FFFFFF', COL.outline, 3);
    P.text(k, x + 100, cy, 34, COL.ink, 'center', true, 120);
    P.lines(label, x + 194, cy, label.includes('\n') ? 32 : 36, COL.ink, 'left', true, 38, w - 214);
  });
  if (!Game.shows(g, 'toggle')) return;   // 第一天开头：还没轮到的先不说
  // 只写今天有谁、在哪个方向，不说怎么认、怎么躲（2026-12-07 起让玩家自己摸索）
  const cues = ['boss', 'cleaner', 'juan', 'hr', 'dark'].filter(k => (k === 'boss' ? g.boss : g[k]));
  const name = { boss: 'who.boss', cleaner: 'who.cleaner', juan: 'who.juan', hr: 'mod.hr', dark: 'mod.dark' };
  panel(rx, t('cues.title'), cues, (k, x, cy) => {
    face(P, k, x + 64, cy, 68);
    P.text(t(name[k]), x + 116, cy - 22, 36, COL.ink, 'left', true, w - 136);
    P.text(t('peek.' + DIR_OF[k]), x + 116, cy + 22, 30, COL.sub, 'left', false, w - 136);
  });
}

// ---------- 谁在哪个方向（2026-12-07 用户定：除了第一天老板，其余不上课，只告诉玩家今天有谁、往哪边看） ----------
// 开局亮出的人缩进对应的"看"按钮，之后一直留在按钮右上角；被抓定格时那个按钮亮起来
const DIR_OF = { boss: 'front', cleaner: 'front', dark: 'front', juan: 'side', hr: 'back' };
// 头像从站立图上裁的方块：[脸中心 x（占图宽）, 边长（占图高）]，从图的顶边开始裁
const HEAD = { boss: [0.5, 0.36], cleaner: [0.4, 0.34], hr: [0.56, 0.35], juan: [0.48, 0.34] };
const FLY_AT = 1.0, FLY_DUR = 0.55, LANDED = FLY_AT + FLY_DUR;   // 开局：停 1 秒，0.55 秒飞进按钮
// 一个人的头像（圆角方块）。e：0 = 开局的大图，裁到半身；1 = 按钮上的小头像，只裁脸
function face(P, n, cx, cy, s, e = 1) {
  const x = cx - s / 2, y = cy - s / 2, rad = Math.min(26, s * 0.3);
  P.box(x, y + Math.max(3, s * 0.026), s, s, rad, COL.outline);
  P.box(x, y, s, s, rad, n === 'dark' ? '#3B3F4E' : COL.panel, COL.outline, s > 80 ? 3 : 2.5);
  if (n === 'dark') {   // 停电：一弯月亮
    P.circle(cx, cy, s * 0.26, '#F3D27A');
    P.circle(cx + s * 0.12, cy - s * 0.08, s * 0.24, '#3B3F4E');
    return;
  }
  const m = M.sprites[n] && M.sprites[n][0];
  const size = m && P.texSize(m.src);
  if (!size) return;
  const [hx, hs] = HEAD[n] || [0.5, 0.36], c = Math.min(size.w, size.h * (0.5 + (hs - 0.5) * e));
  const sx = Math.max(0, Math.min(size.w - c, size.w * hx - c / 2)), pad = s * 0.06;
  P.imageSub(m.src, sx, 0, c, c, x + pad, y + pad, s - pad * 2, s - pad * 2);
}
// 今天在场的人（停电来过就不算了）
function present(g) {
  return ['boss', 'cleaner', 'dark', 'juan', 'hr'].filter(k => (k === 'boss' ? g.boss : k === 'dark' ? g.dark && !g.dark.done : g[k]));
}
// 头像与按钮里的小王之间留出间距。
function badgeSpots(L, g) {
  const by = {}, out = {};
  present(g).forEach(n => { const dir = DIR_OF[n]; if (L.peeks[dir]) (by[dir] = by[dir] || []).push(n); });
  Object.keys(by).forEach(dir => {
    const r = L.peeks[dir], list = by[dir], s = 54, gap = 8, w = list.length * s + (list.length - 1) * gap;
    list.forEach((n, j) => { out[n] = { dir, x: r.x + r.w / 2 - w / 2 + s / 2 + j * (s + gap), y: r.y - 39, s }; });
  });
  return out;
}
// 一排"看"的按钮用同一个字号（取放得下的最小那个），不然英文 Look ahead 比 Look back 小一号
function peekFont(P, L) {
  return Math.min(...Object.keys(L.peeks).map(dir => {
    const r = L.peeks[dir], label = t('peek.' + dir);
    return r.w > 300 ? P.fit(label, 36, r.w - r.h * 0.72 - 70, true) : P.fit(label, 26, r.w - 16, true);
  }));
}

// 按钮：图标为主、文字为辅。k 是弹出动画的大小
const CONTROL_ICONS = 'assets/control-icons.png';
const CONTROL_FRAMES = {"front": [4, 4, 166, 184], "side": [196, 4, 172, 184], "back": [388, 4, 167, 184], "work": [580, 4, 184, 150], "phone": [772, 4, 149, 184]};
function controlIcon(P, name, cx, cy, size) {
  const [x,y,w,h] = CONTROL_FRAMES[name];
  const scale = size / Math.max(w,h);
  P.imageSub(CONTROL_ICONS,x,y,w,h,cx-w*scale/2,cy-h*scale/2,w*scale,h*scale);
}
function iconButton(P, r, k, o) {
  const w = r.w * k, h = r.h * k, x = r.x + (r.w - w) / 2, y0 = r.y + (r.h - h) / 2;
  const edge = o.stroke || COL.outline, depth = 7, dy = o.pressed ? depth - 1 : 0, y = y0 + dy;   // 和其它按钮一样有厚度，按住就沉下去
  P.box(x, y0 + depth, w, h, 28, edge);
  P.box(x, y, w, h, 28, o.fill, edge, 3);
  P.box(x + 6, y + 5, w - 12, h - 11, 23, null, o.fill === CARD ? 'rgba(255,255,255,0.8)' : 'rgba(255,241,202,0.45)', 2);
  if (k < 0.9) return;
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2 + dy, is = r.h * 0.72;
  if (r.w > 300) {
    const px = o.px || P.fit(o.label, o.size, r.w - is - 70, true), tw = P.measure(o.label, px, true), left = cx - (is + 22 + tw) / 2;
    controlIcon(P, o.icon, left + is / 2, cy, is);
    P.text(o.label, left + is + 22, cy, px, o.color, 'left', true);
  } else {
    controlIcon(P, o.icon, cx, y + r.h * 0.37, Math.min(r.h * 0.63, r.w - 30));
    P.text(o.label, cx, y + r.h * 0.83, o.px || 26, o.color, 'center', true, r.w - 16);
  }
}
function drawControls(P, app, g, L, time) {
  const dirs = Object.keys(L.peeks), peekPx = peekFont(P, L);
  // 开局飞进来的人还在路上：先不画他的小头像；落到按钮上时按钮弹一下
  const age = app.opening, flying = age != null && age < LANDED ? themeOf(g) : [], since = age != null ? age - LANDED : 9;
  const landing = since >= 0 && since < 0.4 ? 1 + 0.09 * Math.sin(since / 0.4 * Math.PI) : 1;
  const hit = age != null ? themeOf(g).map(n => DIR_OF[n]) : [];
  if (Game.shows(g, 'look')) {
    dirs.forEach(dir => {
      const on = g.peek === dir, hint = dir === 'back' ? reflectionFlash(g) : 0;
      const bounce = hit.includes(dir) ? landing : 1 + 0.09 * hint;
      if (hint > 0) {
        const r = L.peeks[dir];
        P.setAlpha(hint);
        P.box(r.x - 12, r.y - 10, r.w + 24, r.h + 26, 34, '#86D5EF');
        P.setAlpha(1);
      }
      iconButton(P, L.peeks[dir], pop(g.lookT) * bounce, {
        icon: dir, label: t('peek.' + dir), size: 36, px: peekPx, color: on ? '#FFFFFF' : '#404E64',
        fill: on ? '#404E64' : hint > 0.15 ? '#D5F5FF' : CARD, stroke: hint > 0.15 ? '#247A9D' : '#404E64', pressed: on,
      });
    });
    const spots = badgeSpots(L, g), k = pop(g.lookT);
    Object.keys(spots).reverse().forEach(n => {
      if (flying.includes(n) || k < 0.9) return;
      const b = spots[n];
      face(P, n, b.x, b.y, b.s * (hit.includes(b.dir) ? landing : 1));
    });
  }
  if (!Game.shows(g, 'toggle')) return;
  const tg = L.toggle, phone = g.hands === 'phone';
  // 第一天：影子已经看得到、手机还在手上，大按钮变红跳动。以后不提示（影子可能是保洁阿姨）
  const alarm = g.lv.day === 1 && phone && !g.peek && Game.shadowLevel(g) > 0;
  const fill = alarm ? BTN.red : phone ? COL.blue : g.hands === 'keyboard' ? BTN.green : '#9CA3AF';
  if (app.ui.dragOverToggle) P.box(tg.x - 6, tg.y - 6, tg.w + 12, tg.h + 12, 34, null, COL.amber, 6);
  const clutch = g.slow && !g.slow.saved;   // 千钧一发：大按钮金框、跳得很快
  if (clutch) { P.setAlpha(0.5 + 0.5 * pulse(time, 18)); P.box(tg.x - 12, tg.y - 12, tg.w + 24, tg.h + 24, 38, null, COL.amber, 9); P.setAlpha(1); }
  iconButton(P, tg, pop(g.toggleT) * (clutch ? 1 + 0.07 * pulse(time, 18) : alarm ? 1 + 0.035 * pulse(time, 14) : 1), { icon: phone || g.hands === 'toKeyboard' ? 'work' : 'phone', label: t('hands.' + g.hands), size: 42, color: '#FFFFFF', fill });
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
    const k = Math.min(1, ((t.dur || t.t) - t.t) / 0.25), s = k < 1 ? 0.6 + 0.4 * k + 0.25 * Math.sin(k * Math.PI) : 1;   // 冒出来时弹一下
    P.setAlpha(Math.min(1, t.t * 3));
    around(P, 375, view.y + 68 + i * 70, s, s, 0, () => {
      P.box(375 - w / 2, view.y + 40 + i * 70, w, 56, 28, 'rgba(40,40,46,0.88)');
      P.text(t.text, 375, view.y + 68 + i * 70, px, '#FFFFFF', 'center', true);
    });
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
  const key = kbd && (h.target === 'toggle' ? t('keys.space') : KEY_LABEL[h.target]);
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
    // 点击速度：这一秒几下 · 全局平均（总点击 ÷ 拿着手机的秒数）
    'taps ' + g.stats.inputs + '  now ' + g.taps.filter(x => g.t - x < 1).length + '/s  avg ' + (g.stats.inputs / Math.max(1, g.phoneT || 0)).toFixed(1) + '/s',
  ];
  P.box(10, view.y + 10, 470, 208, 8, 'rgba(0,0,0,0.6)');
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
    if (T > 0.3) around(P, 375 + w * 0.5, top + 60, 1, 1, shake(T - 0.3, 0.3, 0.8, 30), () => icon(P, 'angry', 375 + w * 0.5, top + 60, 110 * pop(T - 0.3) + 0.1));
  } else around(P, 375, top + room * 0.45, 1, 1, shake(T - 0.2, 0.22, 0.8, 30), () => bubble(P, 375, top + room * 0.45, Math.min(120, room * 0.36) * e + 0.1, g.caught.by === 'hr' ? 'form' : 'docs'));
  const b = 12 * pulse(T, 16);
  P.box(r.x - 14 - b, r.y - 14 - b, r.w + 28 + b * 2, r.h + 28 + b * 2, 44, null, '#E24B4A', 12);
  // 他是从哪个方向来的：那个"看"按钮从暗处亮出来、圈一圈，头像放大（不写字，被抓了才知道该看哪）
  const by = g.caught.by, dir = DIR_OF[by], br = dir && L.peeks[dir];
  if (br && Game.shows(g, 'look') && T > 0.3) {
    const q = pop(T - 0.3), o = 8 + 8 * pulse(T, 14), spot = badgeSpots(L, g)[by];
    iconButton(P, br, 1, { icon: dir, label: t('peek.' + dir), size: 36, px: peekFont(P, L), color: '#404E64', fill: CARD, stroke: '#404E64' });
    P.box(br.x - o, br.y - o, br.w + o * 2, br.h + o * 2, 34, null, '#F6C768', 8);
    if (spot) face(P, by, spot.x, spot.y, spot.s * (1 + 0.5 * q));
  }
  P.translate(tx, 0);
}
// 第一天：对错对比，代替地图。拿着手机 ✗ / 对着电脑 ✓
function drawRightWrong(P, t) {
  rightWrongRow(P, t, 754);
}
// ---------- 失败三格图（设计文档 5.2d）----------
// 第一格当时的情况，第二格错在哪（红框 ✗），第三格该怎么做（绿框 ✓）。一格一格弹出，不等弹完就能点"再来一次"
const LOOK_DIR = { boss: 'front', hr: 'back', juan: 'side' };
// 各层共用同一个近景裁框，影子拍桌面、反光拍手机，停电把亮着的手机留在暗处。
function miniDesk(P, r, cue) {
  const crop = cue === 'shadow' ? { x: 243, y: 0, w: 608, h: 608 }
    : cue === 'reflect' ? { x: 227, y: 392, w: 640, h: 640 }
    : { x: 71, y: 0, w: 952, h: 952 };
  const layer = (src, rect) => phoneLayer(P, src, rect, crop, r);
  layer(M.b1.src, wholeDesk);
  if (cue === 'dark') P.rect(r.x, r.y, r.w, r.h, 'rgba(18,20,51,0.76)');
  layer(M.videos[0], M.b1_hand.screen);
  const alpha = P.alpha;
  if (cue === 'shadow') {
    P.setAlpha(alpha * 0.65);
    layer(M['desk-shadow'].src, { x: 259, y: 28, w: 576, h: M.b1.deskBottom - 28 });
  } else if (cue === 'reflect') {
    P.setAlpha(alpha * 0.86);
    layer(M['hr-reflection'].src, { x: 464, y: 508, w: 282, h: 376 });
  }
  P.setAlpha(alpha);
  layer(M.b1_hand.src, wholeDesk);
  if (cue === 'dark') face(P, 'dark', r.x + r.w / 2, r.y + 44, 66);
}
// 只取靠近工位时的脸和半身。看过方向的玩家也能在这一格认出当时的操作。
function comicVisitor(P, r, who, saw) {
  if (who === 'juan') {
    drawImgCover(P, M.b3.patches[saw ? 'stare' : 'look'].src, r);
  } else {
    const m = who === 'hr' ? M.sprites.hr[2] : M.sprites.boss[3];
    const room = who === 'hr' ? M.b4 : M.b2;
    coverSub(P, room.src, 0, 240, room.w, 590, r.x, r.y, r.w, r.h);
    coverSub(P, m.src, 0, 0, m.w, m.h, r.x, r.y + 6, r.w, r.h - 6);
  }
  if (saw) {
    const x = r.x + 38, y = r.y + 38;
    P.circle(x, y, 36, COL.panel, COL.outline, 3);
    icon(P, LOOK_DIR[who], x, y, 60);
  }
}
function comicPlayer(P, r, working) {
  const size = Math.min(r.w, r.h);
  reactionIcon(P, working ? 'typing' : 'playing', r.x + r.w / 2 - 5, r.y + r.h - size * 0.47, size * 0.94);
}
// 遗漏观察时给出两个动作，沿折箭头读。正在看别处时，先收手机再转头。
function comicActions(P, r, look, workFirst) {
  const first = workFirst ? 'work' : look, second = workFirst ? look : 'work';
  icon(P, first, r.x + 57, r.y + 56, 108);
  P.line(r.x + 38, r.y + 118, r.x + 38, r.y + 156, COL.teal, 7);
  P.line(r.x + 35, r.y + 154, r.x + 65, r.y + 154, COL.teal, 7);
  P.poly([[r.x + 60, r.y + 141], [r.x + 77, r.y + 154], [r.x + 60, r.y + 167]], COL.teal);
  icon(P, second, r.x + 136, r.y + 137, 112);
}
function causePanels(P, c) {
  const who = c.by === 'hr' ? 'hr' : c.by === 'juan' ? 'juan' : 'boss', look = LOOK_DIR[who];
  const person = r => comicVisitor(P, r, who, c.why === 'saw');
  const cue = r => {
    if (who === 'juan') return person(r);
    const dark = c.cue === 'dark' || c.snap?.dark;
    miniDesk(P, r, who === 'hr' ? 'reflect' : dark ? 'dark' : 'shadow');
  };
  const playing = r => comicPlayer(P, r, false), typing = r => comicPlayer(P, r, true);
  switch (c.why) {
    case 'early':
    case 'saw':
      return [person, playing, typing];
    case 'late':   // 手机收到一半，圈没走满
      return [cue, r => {
        const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
        iconFit(P, 'phone', cx, cy, 126, 126);
        P.arc(cx, cy, 83, 0, Math.PI * 2, 'rgba(71,58,53,0.18)', 11);
        P.arc(cx, cy, 83, -Math.PI / 2, Math.PI * 0.6, COL.coral, 11);
      }, typing];
    case 'no-look':
    case 'no-cue':
      if (c.cue === 'elsewhere' || (c.cue === 'dark' && who === 'hr')) {
        const wrongWay = c.snap?.peek;
        const mistake = wrongWay && wrongWay !== look
          ? r => icon(P, wrongWay, r.x + r.w / 2 - 10, r.y + r.h / 2 + 10, 154)
          : playing;
        return [person, mistake, r => comicActions(P, r, look, true)];
      }
      return [cue, playing, r => comicActions(P, r, look, false)];
  }
  return null;
}
function drawCause(P, t, panels) {
  causeRow(P, t, panels, 754);
}
// 结算那行字：按原因换
function causeLine(c) {
  const who = c.by === 'hr' ? 'hr' : c.by === 'juan' ? 'juan' : 'boss';
  if (c.why === 'late' && c.snap?.dark && who === 'boss') return t('caught.nocue.dark');
  if (c.cue === 'dark' && who === 'hr') return t('caught.nocue.elsewhere');
  if (c.why === 'early' || c.why === 'late' || c.why === 'saw') return t('caught.' + c.why + '.' + who);
  if (c.why === 'no-cue') return t('caught.nocue.' + c.cue);
  if (c.why === 'no-look' && who !== 'juan') return t('caught.nolook.' + who);
  return null;
}
// ---------- 结算页、被抓页、分数不够页（照 ChatGPT 效果图 art/结算页方案_下班漫画.png 第 2 版，2026-12-07）----------
// 上半屏插图，下面奶油色云边面板：标题 → 星（被抓：原因三格图）→ 放松值和休息币 → 下一件摆件 → 日历图标 + 一个大按钮。
const ENDING_ICONS = 'assets/ending-icons.png';
const endingCells = { sofa: 0, coin: 1, cal: 2 };
function endingIcon(P, key, x, y, w, h) {
  const size = Math.min(w,h);
  return P.imageSub(ENDING_ICONS, endingCells[key]*192, 0, 192, 192, x+(w-size)/2, y+(h-size)/2, size, size);
}
// 铺满一块：按目标比例裁，横向居中、竖向从上往下取（人脸在上面）
function coverSub(P, src, sx, sy, sw, sh, x, y, w, h) {
  const a = w / h;
  if (sw / sh > a) { const nw = sh * a; sx += (sw - nw) / 2; sw = nw; } else sh = sw / a;
  return P.imageSub(src, sx, sy, sw, sh, x, y, w, h);
}
function burst(P, cx, cy, side) {   // 标题两边的黄色爆炸线
  [[-0.6, -24], [0, 0], [0.6, 24]].forEach(([a, oy], i) => {   // 三道短线各自往外甩，不汇成箭头
    const len = i === 1 ? 34 : 26, x0 = cx + (i === 1 ? 0 : -6) * side, y0 = cy + oy;
    P.line(x0, y0, x0 + Math.cos(a) * side * len, y0 + Math.sin(a) * len, '#F2B33D', 10);
  });
}
function spikyPlate(P, cx, cy, w, h, fill) {   // 失败标题的红色爆炸底板
  const n = 18, pts = [];
  for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n, r = i % 2 ? 0.84 : 1; pts.push([cx + Math.cos(a) * w / 2 * r, cy + Math.sin(a) * h / 2 * r]); }
  P.poly(pts.map(([x, y]) => [cx + (x - cx) * 1.035, cy + (y - cy) * 1.07 + 4]), COL.outline);
  P.poly(pts, fill);
}
function ribbon(P, cx, cy, w, h) {   // 星星下面的彩带
  const l = cx - w / 2, r = cx + w / 2, n = 34, t = cy - h / 2, b = cy + h / 2;
  P.poly([[l - n, t + 10], [l + 30, t], [r - 30, t], [r + n, t + 10], [r + n - 20, cy + 4], [r + n, b + 6], [r - 30, b - 4], [l + 30, b - 4], [l - n, b + 6], [l - n + 20, cy + 4]], '#F7D3A0');
}
function causeRow(P, t, panels, y) {
  const W = 210, H = 212;
  [[COL.amber, COL.panel], [COL.coral, '#FFE2D2'], [COL.teal, '#E8EECF']].forEach(([c, fill], j) => {
    const a = Math.min(1, Math.max(0, (t - j * 0.3) / 0.25));
    if (a <= 0) return;
    const x = 30 + j * 240;
    P.setAlpha(a);
    if (j) P.text('›', x - 15, y + H / 2, 46, COL.sub, 'center', true);
    P.box(x, y + 5, W, H, 24, CARD_EDGE);
    P.box(x, y, W, H, 24, fill);
    panels[j]({ x: x + 8, y: y + 8, w: W - 16, h: H - 16 });
    P.box(x, y, W, H, 24, null, c, 6);
    const s = j ? 54 * pop(t - 0.3 - j * 0.3) : 0;
    if (s > 0) icon(P, j === 1 ? 'no' : 'yes', x + W - 42, y + 42, s);
    P.setAlpha(1);
  });
}
function rightWrongRow(P, t, y) {   // 第一天：拿着手机 ✗ / 对着电脑 ✓
  [false, true].forEach((working, j) => {
    const x = 60 + j * 330;
    P.box(x, y + 5, 300, 212, 24, CARD_EDGE);
    P.box(x, y, 300, 212, 24, working ? '#E8EECF' : '#FFE2D2', working ? COL.teal : COL.coral, 6);
    comicPlayer(P, { x: x + 8, y: y + 8, w: 284, h: 196 }, working);
    const s = 66 * pop(t - 0.35 - j * 0.4);
    if (s > 0) icon(P, working ? 'yes' : 'no', x + 250, y + 50, s);
  });
}
function endingPage(P, app, d, g, info, save) {
  if (!P.has(ENDING_ICONS)) return false;
  const caught = !!g, win = !caught && info.result === 'win', top = blockTop(d), lv = LEVELS[app.levelIndex];
  const who = caught ? (g.caught.by === 'hr' || g.caught.by === 'juan' ? g.caught.by : 'boss') : null;
  const hit = (id, x, y, w, h) => app.buttons.push({ id, rect: { x: P.tx + x, y: P.ty + y, w, h } });
  const item = win && (itemById[app.preview] || recommend(save));
  const revive = caught && !g.reviveUsed && (!FEATURES.rewardedRevive || rewardedAvailable());
  const links = win ? (info.hasNext ? [['retry', t('res.again')]] : []).concat(FEATURES.copy ? [['copy', t('res.copy')]] : []) : [];
  // 尺寸照效果图（627 宽的图放大到 750）。先算下面一共多高，剩下的给插图，插图太高就把多的分给间距
  const stats = caught ? g.stats : info.stats;
  const showRisk = stats && (stats.clutches > 0 || stats.dareBonus >= 0.05);
  const TITLE = 172, STARS = 104, CAUSE = 296, CARD_H = win ? 156 : 140, ITEM_H = 178, REST = 56, FOOT = 140, REV = 122, LINKS = 54, AD_H = 62;
  const scoreHeight = CARD_H + (showRisk ? 46 : 0);
  const doubleCoins = win && rewardedAvailable() && info.coins > 0 && !info.coinsDoubled;
  const blocks = [TITLE, caught ? CAUSE : STARS, scoreHeight].concat(doubleCoins ? [AD_H] : [], item ? [ITEM_H] : [], caught ? [] : [REST], revive ? [REV] : [], [FOOT], links.length ? [LINKS] : []);
  const gaps = blocks.length - 1, screenH = d.H - d.safeBottom, need = blocks.reduce((a, b) => a + b, 0) + gaps * 18 + 26;
  const IHmax = Math.round(screenH * (win ? 0.44 : 0.48));
  let IH = Math.max(330, Math.min(IHmax, screenH - need)), gap = 18 + Math.min(26, Math.max(0, screenH - need - IH) / gaps);
  if (screenH - need < 330) gap = Math.max(6, 18 - (330 - (screenH - need)) / gaps);
  IH = Math.min(IH, screenH - need + (18 - gap) * gaps);
  fullRect(P, d, CREAM);
  const age = caught ? app.caughtT - 1.1 : app.time - (info.at || 0);   // 这一页出来多久了
  P.translate(d.ox + (caught ? shake(age, 16, 0.35, 50) : 0), top);   // 被抓：整页一震
  const iy = -top, PT = iy + IH;   // PT：面板顶（块坐标）
  // 插图：从屏幕最上面画到面板顶下面一点（云边会盖住）
  const ih = IH + 40, punch = caught ? 1 + 0.14 * Math.max(0, 1 - age / 0.3) ** 2 : 1;   // 被抓：插图先怼到脸上再退回去
  if (punch > 1) P.push(375, iy + ih * 0.45, punch, punch);
  if (win) { const m = M.e3_full; coverSub(P, m.src, m.w * 0.17, m.h * 0.03, m.w * 0.68, m.h * 0.86, 0, iy, 750, ih); }   // E3 六点下班伸懒腰，裁紧一点让人物像效果图那么大
  else if (who === 'boss') {   // E1 老板勾手：方图，顶上留白给台词的那块不要，脸放在可见区域 40% 左右
    const m = M.e1, sh = Math.min(m.h, m.w * ih / 750), y0 = Math.max(0, Math.min(m.h - sh, m.h * 0.44 - sh * 0.42));
    P.imageSub(m.src, 0, y0, m.w, sh, 0, iy, 750, ih);
  } else if (caught) {
    // HR 的眼睛比同事低很多。按脸的位置裁，短屏也要留出云边上方的表情。
    const m = who === 'hr' ? M.e4 : M.e8, eyes = who === 'hr' ? 0.68 : 0.38;
    const sh = Math.min(m.h, m.w * ih / 750), sw = sh * 750 / ih;
    const y0 = Math.max(0, Math.min(m.h - sh, m.h * eyes - sh * 0.43));
    P.imageSub(m.src, (m.w - sw) / 2, y0, sw, sh, 0, iy, 750, ih);
  } else {
    drawImgCover(P, M.e7.src, { x: 0, y: iy, w: 750, h: ih });
  }
  if (punch > 1) P.pop();
  // 云边面板：中间一个大圆顶托住标题，两边小波浪
  P.rect(0, PT + 46, 750, d.H, CREAM);
  P.ellipse(375, PT + 74, 350, 96, CREAM);
  [[18, 46, 52], [96, 40, 40], [654, 40, 40], [732, 46, 52]].forEach(([x, oy, r]) => P.circle(x, PT + oy + r * 0.6, r, CREAM));
  // 标题
  let y = PT + 20;
  const ty = y + TITLE / 2;
  if (win) {
    const s = info.allClear ? t('res.all', { n: LEVELS.length }) : t('ending.win'), px = P.fit(s, info.allClear ? 76 : 124, 520, true);
    const tw = P.measure(s, px, true), [dy, sx, sy] = landing(age - 0.05);   // "下班啦！"掉下来，落地压扁再弹回
    around(P, 375, ty + dy + px * 0.45, sx, sy, 0, () => P.text(s, 375, ty + dy, px, '#5A3A2C', 'center', true, 0, '#5A3A2C', Math.round(px / 26)));
    const bk = age < 0.45 ? Math.max(0.01, pop(age - 0.2)) : 1 + 0.12 * pulse(app.time, 8);   // 两边的爆炸线落地才弹出来，之后一跳一跳
    [-1, 1].forEach(side => { const bx = 375 + side * (tw / 2 + 30); around(P, bx, ty, bk, bk, 0, () => burst(P, bx, ty, side)); });
  } else {
    const s = caught ? t('ending.caught') : t('res.lazy'), px = P.fit(s, caught ? 96 : 60, 540, true);
    const tw = P.measure(s, px, true), a = Math.max(0, age);
    // 被抓：红牌砸下来再左右抖；没达标：像"下班啦"一样掉下来压扁，掉得慢一点
    const k = caught && a < 0.14 ? 1.7 - 0.7 * a / 0.14 : 1, ox = caught ? shake(a - 0.14, 14, 0.5, 40) : 0;
    const [dy, sx, sy] = caught ? [0, k, k] : landing(age - 0.05, 160);
    around(P, 375, caught ? ty : ty + dy + (px + 96) / 2, sx, sy, 0, () => {
      spikyPlate(P, 375 + ox, ty + dy, tw + 190, px + 96, '#D46A55');
      P.text(s, 378 + ox, ty + dy + 5, px, COL.outline, 'center', true, 0, COL.outline, Math.round(px / 16));
      P.text(s, 375 + ox, ty + dy, px, '#FFFFFF', 'center', true, 0, '#FFFFFF', Math.round(px / 30));
    });
  }
  y += TITLE + gap;
  // 星（被抓：原因三格图）
  if (!caught) {
    const age = app.time - (info.at || 0), cy = y + STARS / 2 - 6;
    ribbon(P, 375, cy + 8, 440, 66);
    [0, 1, 2].forEach(i => {
      const x = 245 + i * 130, k = age - 0.25 - i * 0.3;
      starShape(P, x, cy, 46, '#EFE0C6', CARD_EDGE);
      const r = i < info.stars ? 54 * pop(k) : 0;
      // 转着弹出来；落定以后隔一阵三颗挨个晃一下
      if (r > 0) around(P, x, cy, 1, 1, k < 0.3 ? -1.3 * (1 - k / 0.3) : wiggle(app.time - i * 0.12, 3.2, 0.14), () => starShape(P, x, cy, r, '#F6C445', COL.outline));
    });
    y += STARS + gap;
  } else {
    const c = g.caught, panels = (g.lv.day !== 1 || c.why === 'early') && causePanels(P, c);
    const why = causeLine(c) || t('caught.' + who + '.why');
    P.text(why, 375, y + 16, P.fit(why, 32, 700, true), COL.ink, 'center', true);
    if (panels) causeRow(P, app.caughtT - 1.1, panels, y + 60); else rightWrongRow(P, app.caughtT - 1.1, y + 60);
    y += CAUSE + gap;
  }
  // 放松值 · 休息币
  const S = y, score = Math.floor(caught ? g.moyu : info.moyu), target = caught ? g.lv.target : info.target;
  P.box(28, S + 6, 694, scoreHeight, 38, CARD_EDGE);
  P.box(28, S, 694, scoreHeight, 38, CARD, CARD_EDGE, 3);
  endingIcon(P, 'sofa', 42, S + (CARD_H - 120) / 2, 124, 120);
  const barW = win ? 260 : 510, lx = 178;
  P.text(win ? t('ending.score', { n: score }) : t('res.score', { n: score, max: target }), lx, S + CARD_H * 0.36, 42, COL.ink, 'left', true, barW + 20);
  P.box(lx, S + CARD_H * 0.62, barW, 32, 16, '#EEDFCB', COL.outline, 3);
  const f = Math.min(1, score / Math.max(1, win ? lv.stars[2] : target));
  if (f > 0.03) P.box(lx + 5, S + CARD_H * 0.62 + 5, Math.max(22, (barW - 10) * f), 22, 11, win ? '#9DB862' : '#D97A5F');
  if (win) {
    P.line(466, S + 22, 466, S + CARD_H - 22, CARD_EDGE, 3);
    // 休息币：星星弹完以后从 0 数上去，金币边数边转，数完弹一下（看广告翻倍时从原来的数接着数）
    const from = info.coinFrom || 0, ct = info.coinAt != null ? app.time - info.coinAt : age - 0.35 - info.stars * 0.3, cf = Math.max(0, Math.min(1, ct / 0.55));
    const spin = cf > 0 && cf < 1 ? Math.max(0.12, Math.abs(Math.cos(ct * 16))) : 1, land = cf >= 1 ? 1 + 0.25 * Math.max(0, 1 - (ct - 0.55) / 0.25) : 1;
    around(P, 528, S + CARD_H / 2, spin * land, land, 0, () => endingIcon(P, 'coin', 484, S + CARD_H / 2 - 44, 88, 88));
    around(P, 582, S + CARD_H / 2 + 2, land, land, 0, () => P.text('+' + Math.round(from + (info.coins - from) * cf), 582, S + CARD_H / 2 + 2, 64, COL.coral, 'left', true, 130));
  }
  if (showRisk) {
    const sy = S + CARD_H;
    P.line(58, sy - 4, 692, sy - 4, CARD_EDGE, 2);
    P.text(t('ending.clutch', { n: stats.clutches }), 203, sy + 17, 28, COL.sub, 'center', true, 300);
    P.text(t('ending.dare', { n: num(stats.dareBonus, 1) }), 547, sy + 17, 28, COL.amber, 'center', true, 300);
  }
  y += scoreHeight + gap;
  if (doubleCoins) {
    button(P, app, 'doubleCoins', { x: 478, y, w: 244, h: AD_H - 4 }, '×2', { fill: '#E2A23B', size: 34, ad: true });
    y += AD_H + gap;
  }
  // 下一件摆件（点卡片进"我的工位"，点价格直接买）
  if (item) {
    P.box(28, y, 694, ITEM_H, 38, '#EEF0D6');
    hit('shop', 28, y, 430, ITEM_H);
    itemArt(P, item.id, 40, y + 12, ITEM_H - 24);
    P.text(t('ending.unlock'), 204, y + ITEM_H * 0.34, 32, COL.sub, 'left', true, 250);
    P.text(t('decor.' + item.id), 204, y + ITEM_H * 0.66, 50, COL.ink, 'left', true, 250);
    const can = save.owned[item.id] || save.coins >= item.price;
    const bx = 466, by = y + (ITEM_H - 92) / 2;
    button(P, app, 'buyNow:' + item.id, { x: bx, y: by, w: 238, h: 92 }, priceAction(save, item), { fill: can ? BTN.red : BTN.grey, size: 46 });
    if (!save.owned.plant && item.id === 'plant' && app.time - info.at > 1.05) drawHand(P, 680, by + 96, Math.floor(app.time * 2) % 2, 0.3);
    y += ITEM_H + gap;
  }
  // 带薪休息多久（微信：月薪和带薪收益）
  if (!caught) {
    const ry = y + REST / 2, rest = t('res.rest', { day: info.levelName, n: info.minutes });
    if (!FEATURES.salary) P.text(rest, 375, ry, 30, COL.sub, 'center', true, 680);
    else if (save.salary > 0) P.text(rest + '  ' + t('res.pay', { n: info.income.toFixed(1) }), 375, ry, 32, COL.coral, 'center', true, 680);
    else {
      const msg = rest + '  ·  ' + t('res.askPay'), px = P.fit(msg, 30, 640, true), w = Math.min(694, P.measure(msg, px, true) + 60);
      P.box(375 - w / 2, ry - 28, w, 56, 28, '#FFF4E0', CARD_EDGE, 3);
      P.text(msg, 375, ry + 1, px, '#B45309', 'center', true); hit('salary', 375 - w / 2, ry - 28, w, 56);
    }
    y += REST + gap;
  }
  // 按钮：左边日历图标，右边一个大按钮；被抓还有"再歇一会儿"。贴着屏幕底部放
  let base = Math.max(y, d.H - d.safeBottom - top - 22 - (links.length ? LINKS : 0) - FOOT - (revive ? REV : 0));
  if (revive) {
    button(P, app, 'revive', { x: 28, y: base, w: 694, h: REV - 18 }, t('caught.revive'), { fill: '#E2A23B', size: 38, ad: FEATURES.rewardedRevive });
    base += REV;
  }
  endingIcon(P, 'cal', 26, base + (FOOT - 120) / 2, 120, 120);
  hit('menu', 20, base, 132, FOOT);
  const retry = !win || !info.hasNext, mainId = retry ? 'retry' : 'next', hb = age > 1.2 && app.pressedId !== mainId ? beat(app.time) : 1;   // 主按钮一会儿"咚咚"跳一下
  around(P, 443, base + FOOT / 2, hb, hb, 0, () => button(P, app, mainId, { x: 164, y: base + 4, w: 558, h: FOOT - 8 }, t(retry ? 'ending.retry' : 'res.next') + '  ›', { fill: retry ? '#C9604A' : '#7C9A4B', size: 64 }));
  links.forEach(([id, label], i) => {
    const x = links.length === 1 ? 443 : 300 + i * 290, ly = base + FOOT + LINKS / 2;
    P.text(label, x, ly, 27, COL.sub, 'center', true, 260);
    hit(id, x - 130, ly - 27, 260, 54);
  });
  if (win && app.time - (info.at || 0) < 0.72) { const age = app.time - info.at; P.setAlpha(1 - age / 0.72); confetti(P, 375, ty + 90, age * 0.55, 22, 260); P.setAlpha(1); }
  // 右上角"终极挑战：解锁全部关卡"（结算页才有，被抓页不放；全解锁了就不放）。一圈金光一明一暗地勾人
  // 新玩家前两天不放（买不起，还跟"下一天"抢注意力）：第三天起，或者这一天已经打了两次还没过（2026-12-07 用户定）
  const today = LEVELS[app.levelIndex].day, lure = !caught && (save.unlocked >= 4 || ((save.tries?.[today] || 0) >= 2 && !save.cleared[today]));   // 被抓页没有存档对象，也不放
  if (lure && save.unlocked < LEVELS.length) {
    const r = { x: 486, y: d.safeTop - top + 16, w: 240, h: 96 }, glow = 0.25 + 0.35 * pulse(app.time, 3.2);
    const hb = app.pressedId === 'unlockAsk' ? 1 : 1 + 0.6 * (beat(app.time, 4.5) - 1);   // 隔一阵轻轻跳一下
    around(P, r.x + r.w / 2, r.y + r.h / 2, hb, hb, 0, () => {
      P.setAlpha(glow); P.box(r.x - 8, r.y - 8, r.w + 16, r.h + 22, 30, '#FFE08A'); P.setAlpha(1);
      button(P, app, 'unlockAsk', r, '', { fill: BTN.gold, radius: 28 });
      const dy = app.pressedId === 'unlockAsk' ? 6 : 0;
      P.text(t('unlockAll.tag'), r.x + r.w / 2, r.y + 30 + dy, 24, '#FFF4D6', 'center', true, r.w - 24);
      P.text(t('unlockAll.btn'), r.x + r.w / 2, r.y + 64 + dy, 30, '#FFFFFF', 'center', true, r.w - 20, COL.outline, 4);
    });
  }
  P.translate(0, 0);
  return true;
}
export function drawCaught(P, app, g, d) {
  app.buttons.length = 0;
  const tx = P.tx;
  if (endingPage(P, app, d, g, null, null)) { P.translate(tx, 0); return; }
  P.translate(0, 0);
  P.rect(0, 0, d.W, d.H, 'rgba(25,25,30,0.88)');
  P.rect(0, blockTop(d) + 1060, d.W, d.H, 'rgba(25,25,30,0.97)');   // 按钮区再压一层，下面的"看前方""切回工作"不透出来
  P.translate(d.ox, blockTop(d));
  const [img, line, why] = {
    hr: ['e4', t('caught.hr'), t('caught.hr.why')],
    juan: ['e8', t('caught.juan'), t('caught.juan.why')],
  }[g.caught.by] || ['e1', t('caught.boss'), t('caught.boss.why')];
  if (!P.image(M[img].src, 75, 0, 600, 600)) P.box(75, 0, 600, 600, 0, '#555');
  P.box(50, 34, 650, 104, 28, COL.panel, COL.outline, 3);
  P.text(line, 375, 86, lang === 'zh' && line.length > 10 ? 34 : 40, COL.ink, 'center', true, cap(600));
  // 第一天：除了"拿回太早"，还是对错两格
  const c = g.caught, panels = (g.lv.day !== 1 || c.why === 'early') && causePanels(P, c), sub = panels && causeLine(c);
  P.text(sub || why, 375, 633, 33, COL.panel, 'center', true, cap(690));
  if (panels) drawCause(P, app.caughtT - 1.1, panels);
  else if (g.lv.day === 1) drawRightWrong(P, app.caughtT - 1.1); else drawCaughtMap(P, g.caught);
  if (FEATURES.rewardedRevive) {
    const again = { fill: COL.teal, size: 38 };
    if (g.reviveUsed || !rewardedAvailable()) button(P, app, 'retry', { x: 60, y: 1086, w: 630, h: 116 }, t('caught.retry'), again);
    else {
      button(P, app, 'retry', { x: 60, y: 1086, w: 305, h: 116 }, t('caught.retry'), again);
      button(P, app, 'revive', { x: 385, y: 1086, w: 305, h: 116 }, '', { fill: COL.amber });
      P.box(397, 1100, 88, 88, 18, COL.panel);
      adIcon(P, 411, 1114, 60, COL.amber);
      P.lines(t('caught.revive'), 588, 1144, 34, '#FFFFFF', 'center', true, 42, 176);
    }
    button(P, app, 'menu', { x: 60, y: 1226, w: 630, h: 84 }, t('calendar'), { fill: COL.panel, color: COL.ink, size: 30 });
    P.translate(tx, 0);
    return;
  }
  if (!g.reviveUsed) {
    button(P, app, 'revive', { x: 60, y: 1086, w: 630, h: 96 }, t('caught.revive'), { fill: COL.amber, size: 32 });
    P.text(t('caught.once'), 375, 1198, 20, '#C9C4B8', 'center');
  }
  button(P, app, 'retry', { x: 60, y: 1222, w: 300, h: 88 }, t('caught.retry'), { fill: COL.panel, color: COL.ink, size: 30 });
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
  const breathe = 1 + 0.025 * Math.sin(time * 2.4), bob = 6 * Math.sin(time * 1.2);   // 标题一呼一吸、上下飘
  around(P, 375, tY + bob, breathe, breathe, 0, () => {
    [[-5, 0], [5, 0], [0, -5], [0, 5], [-4, -4], [4, 4], [-4, 4], [4, -4]].forEach(o =>
      P.text(t('title'), 375 + o[0], tY + bob + o[1], 110, '#FFFFFF', 'center', true, cap(690)));
    P.text(t('title'), 375, tY + bob, 110, COL.ink, 'center', true, cap(690));
  });
  const by = d.H - d.safeBottom - 164, hb = app.pressedId === 'cover' ? 1 : beat(time, 1.6);
  around(P, 375, by + 52, hb, hb, 0, () => button(P, null, 'cover', {x: 165, y: by, w: 420, h: 104}, t('cover.start'), {fill: BTN.red, size: 44, pressed: app.pressedId === 'cover'}));
  P.setAlpha(1);
  P.translate(0, 0);
  app.buttons.push({ id: 'cover', btn: true, rect: { x: 0, y: 0, w: d.W, h: d.H } });
}

// ---------- 日历 ----------
export function drawMenu(P, app, save, d) {
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  // 在短屏上先收紧标题和日历的留白，给胶囊、底部按钮和预告留足空间。
  const compact = Math.max(0, Math.min(1, (1334 - (d.H - d.safeTop - d.safeBottom)) / 200));
  const rowY = (normal, short) => Math.round(normal + (short - normal) * compact);
  // 暗门：左上角连点 12 下解锁全部（看不见，先放进去，别的按钮盖在上面）
  app.buttons.push({ id: 'secret', btn: true, rect: { x: 0, y: 0, w: P.tx + 190, h: P.ty + 200 } });
  pageTitle(P, t('title'), rowY(150, 64), rowY(104, 80), 660);
  // 休息币
  const cw = Math.max(170, P.measure(String(save.coins), 38, true) + 110);
  const coinY = rowY(218, 118);
  card(P, { x: 375 - cw / 2, y: coinY, w: cw, h: 70 }, { radius: 35 });
  coinText(P, save.coins, 375, coinY + 35, 38, TITLE_INK, 'center');
  // 翻周（后面的周没解锁也能翻过去看）
  const pages = Math.ceil(LEVELS.length / DAYS_PER_PAGE), first = app.page * DAYS_PER_PAGE;
  const weekY = rowY(314, 206);
  P.text(t('menu.week', { n: app.page + 1, a: first + 1, b: Math.min(LEVELS.length, first + DAYS_PER_PAGE) }), 375, weekY + 38, 36, COL.sub, 'center', true, 360);
  const arrow = (id, x, dir, on) => {   // 字体里的 ‹ › 太小，自己画三角
    const r = { x, y: weekY, w: 96, h: 80 }, dy = on && app.pressedId === id ? 6 : 0;
    if (on) button(P, app, id, r, '', { fill: BTN.light, radius: 30 });
    else P.box(r.x, r.y, r.w, r.h, 30, '#F3E2C8', CARD_EDGE, 3);
    const cx = r.x + r.w / 2 + dir * 3, cy = r.y + r.h / 2 + dy;
    P.poly([[cx + dir * 14, cy], [cx - dir * 10, cy - 18], [cx - dir * 10, cy + 18]], on ? COL.ink : '#CDBBA6');
  };
  arrow('page:-1', 38, -1, app.page > 0);
  arrow('page:1', 616, 1, app.page < pages - 1);
  // 六天：撕页日历
  const days = LEVELS.slice(first, first + DAYS_PER_PAGE).map((lv, i) => ({ name: lv.name, idx: first + i }));
  days.forEach((dd, i) => {
    const c = i % 3, row = Math.floor(i / 3), r = { x: 38 + c * 234, y: rowY(432, 320) + row * rowY(272, 258), w: 206, h: rowY(240, 230) };
    const open = dd.idx < save.unlocked, cleared = save.cleared[dd.idx + 1];
    const dy = open ? cardButton(P, app, 'day:' + dd.idx, r, { stroke: COL.outline, edge: COL.outline, depth: 7 }) : card(P, r, { fill: '#F1E3CF', stroke: CARD_EDGE });
    const y = r.y + dy, head = open ? (cleared ? BTN.green : BTN.red) : '#CDBBA6';
    P.box(r.x + 3, y + 3, r.w - 6, 76, 27, head);
    P.rect(r.x + 3, y + 50, r.w - 6, 29, head);
    for (const ox of [52, 154]) P.box(r.x + ox - 6, y - 12, 12, 30, 6, COL.outline);
    P.text(dd.name, r.x + r.w / 2, y + 44, lang === 'zh' && dd.name.length <= 3 ? 44 : 34, '#FFFFFF', 'center', true, r.w - 24);
    const art = [1, 13, 19, 25, 31].includes(dd.idx + 1) ? catalog.find(it => it.day === dd.idx + 1).id : dd.idx + 1 === 7 ? 'cake' : dd.idx + 1 === 10 ? 'cat' : null;
    if (!open) {
      app.buttons.push({ id: 'unlockAsk', rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });   // 点没解锁的天：问要不要解锁全部
      P.text(t('menu.locked'), r.x + r.w / 2, y + 140, 28, COL.faint, 'center', true, r.w - 24);
      if (art) { P.setAlpha(0.45); itemArt(P, art, r.x + r.w / 2 - 26, y + 172, 52); P.setAlpha(1); }
      return;
    }
    const st = save.stars[dd.idx + 1] || 0, sy = art ? y + 128 : y + 158;
    [0, 1, 2].forEach(k => starShape(P, r.x + r.w / 2 + (k - 1) * 58, sy, 24, k < st ? '#F6C445' : '#EFE0C6', k < st ? COL.outline : CARD_EDGE));
    if (art) itemArt(P, art, r.x + r.w / 2 - 28, y + 168, 56);
    if (!cleared) {   // "新"角标
      const tw = Math.max(54, P.measure(t('menu.new'), 24, true) + 26);
      const ox = wiggle(app.time + i * 0.5, 3.4, 5), k = 1 + Math.abs(ox) * 0.03;   // 隔一阵抖一抖，抖的时候鼓一点
      around(P, r.x + r.w - tw / 2 + 8, y + 6, k, k, 0, () => {
        P.box(r.x + r.w - tw + 8 + ox, y - 14, tw, 40, 20, BTN.gold, COL.outline, 3);
        P.text(t('menu.new'), r.x + r.w - tw / 2 + 8 + ox, y + 6, 24, '#FFFFFF', 'center', true);
      });
    }
  });
  // 休息方式（解锁第二种以后，日历上随时换，记在存档里）
  const multi = LEVELS.findIndex(l => l.activities.length > 1);
  let y = rowY(1000, 838);
  if (C.SHOW_RANK) { button(P, app, 'rank', { x: 38, y, w: 674, h: 80 }, t('menu.rank'), { fill: BTN.light }); y += 104; }
  else if (multi >= 0 && save.unlocked > multi) {
    const ids = LEVELS[multi].activities, cur = ids.indexOf(save.activity) >= 0 ? save.activity : ids[0];
    segmented(P, app, { x: 38, y, w: 674, h: 84 }, ids, cur, id => 'act:' + id, id => ACTIVITIES[id].name);
  }
  y = rowY(1112, 944);
  // 底部：设置（方形） + 我的工位（大按钮）
  button(P, app, 'settings', { x: 38, y, w: 150, h: 116 }, t('menu.settings'), { fill: BTN.light, size: 32, radius: 36 });
  button(P, app, 'shop', { x: 212, y, w: 500, h: 116 }, t('shop.title'), { fill: BTN.green, size: 48 });
  if (catalog.some(i => newlyAffordable(save, i))) P.circle(700, y + 8, 14, COL.coral, '#FFFFFF', 3);
  const soon = upcoming(save.unlocked);   // 后面还有新东西就预告；全解锁了不再放说明（三行字会压到按钮）
  if (soon) P.text(soon, 375, rowY(1290, 1098), 28, COL.sub, 'center', true, 680);
  P.translate(0, 0);
}

// 首次解锁长按玩法时，两张卡直接开局，后续可以回日历切换。
export function drawActivityChoice(P, app, d, lv) {
  const h = 670, age = app.time - app.choiceAt;
  app.buttons.length = 0;
  fullRect(P, d, 'rgba(45,28,20,0.62)');
  P.translate(d.ox, blockTop(d, h));
  card(P, { x: 34, y: 0, w: 682, h }, { fill: CREAM, stroke: COL.outline, edge: COL.outline, lw: 5, radius: 48, depth: 9 });
  P.box(223, 24, 304, 54, 27, '#F6C764', COL.outline, 3);
  P.text(t('choice.new'), 375, 51, 31, COL.ink, 'center', true, 276);
  pageTitle(P, t('choice.title', { day: lv.name }), 133, 58, 594);
  lv.activities.forEach((id, i) => {
    const act = ACTIVITIES[id], hold = act.input === 'hold', x = 216 + i * 318;
    const dy = cardButton(P, app, 'choice-' + id, { x: x - 145, y: 193, w: 290, h: 332 }, {
      fill: hold ? '#ECF1D2' : '#FFF6E2', stroke: COL.outline, edge: COL.outline, lw: 4, depth: 8, radius: 36,
    });
    const y = 193 + dy, k = 0.84 + 0.16 * pop(age - i * 0.12);
    if (hold) reactionIcon(P, 'gamepad', x - 9, y + 101, 184 * k);
    else controlIcon(P, 'phone', x - 10, y + 103, 166 * k);
    const ph = age % (hold ? act.roundTime : 0.72) / (hold ? act.roundTime : 0.72);
    const down = hold || ph < 0.42, hx = x + 36, hy = y + 132;
    P.circle(hx, hy, 25, 'rgba(255,255,255,0.85)');
    P.arc(hx, hy, 25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (hold ? Math.max(0.01, ph) : 1), hold ? COL.teal : COL.amber, 6);
    drawHand(P, hx + (down ? 0 : 10), hy + (down ? 0 : 12), down, 0.35);
    P.text(t('act.' + id), x, y + 226, 42, COL.ink, 'center', true, 252);
    P.text(t('choice.' + id, { s: act.roundTime }), x, y + 284, 33, hold ? COL.teal : COL.amber, 'center', true, 252);
  });
  button(P, app, 'choice-close', { x: 232, y: 564, w: 286, h: 74 }, t('back'), { fill: BTN.light, size: 32 });
  P.translate(0, 0);
}

// 解锁全部关卡（日历页弹窗）
export function drawUnlockAll(P, app, save, d) {
  fullRect(P, d, 'rgba(40,24,18,0.55)');
  app.buttons.push({ id: 'unlockClose', btn: true, rect: { x: 0, y: 0, w: d.W, h: d.H } });   // 点外面关掉
  const h = 690, top = Math.round(d.H / 2 - h / 2), price = C.UNLOCK_ALL_PRICE, can = save.coins >= price;
  P.translate(d.ox, top);
  card(P, { x: 85, y: 0, w: 580, h }, { fill: CREAM, stroke: COL.outline, edge: COL.outline, lw: 4, radius: 44, depth: 9 });
  app.buttons.push({ id: 'unlockNoop', btn: true, rect: { x: 85 + P.tx, y: P.ty, w: 580, h } });   // 点卡片本身不关
  const tw = P.measure(t('unlockAll.tag'), 26, true) + 40;
  P.box(375 - tw / 2, 18, tw, 44, 22, BTN.gold, COL.outline, 3);
  P.text(t('unlockAll.tag'), 375, 40, 26, '#FFFFFF', 'center', true);
  pageTitle(P, t('unlockAll.btn'), 98, 56, 500);
  // 一沓日历 + 天数
  endingIcon(P, 'cal', 375 - 74, 150, 148, 148);
  P.box(430, 242, 96, 64, 32, BTN.red, COL.outline, 3);
  P.text(String(LEVELS.length), 478, 274, 38, '#FFFFFF', 'center', true);
  P.lines(t('unlockAll.desc', { n: LEVELS.length }), 375, 362, 32, COL.ink, 'center', true, 46, 500);
  button(P, app, 'unlockBuy', { x: 135, y: 436, w: 480, h: 112 }, '● ' + price, { fill: can ? BTN.green : BTN.grey, size: 48 });
  if (can) {   // "你有 ●N"
    const have = t('unlockAll.have'), hw = P.measure(have, 26, true), cw = 26 * 1.4 + P.measure(String(save.coins), 26, true), x0 = 375 - (hw + 10 + cw) / 2;
    P.text(have, x0, 586, 26, COL.sub, 'left', true); coinText(P, save.coins, x0 + hw + 10, 586, 26, COL.sub, 'left');
  }
  else P.text(t('unlockAll.short', { n: price - save.coins }), 375, 586, 26, COL.coral, 'center', true, 480);
  button(P, app, 'unlockClose', { x: 210, y: 612, w: 330, h: 60 }, t('unlockAll.later'), { fill: BTN.light, size: 28 });
  P.translate(0, 0);
}

export function drawSettings(P, app, save, d) {
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  pageTitle(P, t('settings.title'), 170, 84);
  const rows = [
    ...(FEATURES.salary ? [['salary', t('settings.salary') + (save.salary ? '  ¥' + save.salary : '')]] : []),
    ['sound', t('settings.sound', { v: t(save.sound ? 'settings.on' : 'settings.off') })],
  ];
  if (langs.length > 1) rows.push(['language', t('settings.lang', { v: langName(lang) })]);
  rows.push(['reset', t(app.resetAsk > 0 ? 'settings.resetSure' : 'settings.reset')]);
  rows.forEach(([id, label], i) => button(P, app, id, { x: 75, y: 300 + 150 * i, w: 600, h: 112 }, label,
    { fill: id === 'reset' && app.resetAsk > 0 ? BTN.red : BTN.light, size: 38, radius: 40 }));
  button(P, app, 'menu', { x: 75, y: 1110, w: 600, h: 120 }, t('back'), { fill: BTN.green, size: 48 });
  if (VERSION) P.text('v' + VERSION, 375, 1290, 26, COL.faint, 'center');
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

// 第 7 天起的说明页：四个事件一排，今天加难的标红
function modsLine(lv) {
  return lv.day === LEVELS.length ? t('mods.last') : t('mods.today', { list: lv.mods.length === Object.keys(MODS).length ? t('mods.all') : lv.mods.map(k => (lang === 'zh' ? MODS[k].tag : MODS[k].name)).join(t('list.sep')) });
}
function drawMods(P, lv) {
  const keys = Object.keys(MODS), w = 152, gap = 12, x0 = 375 - (keys.length * w + (keys.length - 1) * gap) / 2;
  keys.forEach((k, i) => {
    const on = lv.mods.includes(k), x = x0 + i * (w + gap);
    P.box(x, 738, w, 50, 16, on ? COL.coral : '#EFE4D2', on ? COL.outline : COL.line, on ? 3 : 2);
    P.text(MODS[k].name + (on ? ' ↑' : ''), x + w / 2, 763, 26, on ? '#FFFFFF' : COL.sub, 'center', true, cap(w - 12));
  });
  const text = modsLine(lv);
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
  if (lv.day===7) {
    itemArt(P,'cake',160,300,140); P.text('→',375,370,64,COL.teal,'center',true); icon(P,'phone',534,366,128);
    drawSprite(P,'boss',3,223,675,130); drawSprite(P,'hr',1,312,675,130);
    P.text('→',404,604,60,COL.ink,'center',true); icon(P,'work',545,614,124);
  } else drawOfficeBriefing(P, lv);
  if (lv.mods) drawMods(P, lv);
  // 说明文字太长时自动缩小字号
  const widest = Math.max.apply(null, lv.intro.split('\n').map(l => P.measure(l, 28)));
  P.lines(lv.intro, 375, lv.mods ? 846 : 800, Math.min(28, Math.floor(28 * 680 / widest)), COL.ink, 'center');
  if (lv.activities.length > 1) {
    P.text(t('intro.how'), 375, 890, 28, COL.sub, 'center', false, cap(640));
    const n = lv.activities.length, cw = (630 - 20 * (n - 1)) / n;
    lv.activities.forEach((id, i) => {
      const a = ACTIVITIES[id];
      const r = { x: 60 + i * (cw + 20), y: 920, w: cw, h: 150 };
      const on = activity === id;
      P.box(r.x, r.y, r.w, r.h, 24, on ? '#E1F5EE' : COL.panel, on ? COL.teal : COL.line, on ? 4 : 2);
      P.text(a.name, r.x + r.w / 2, r.y + 48, n > 2 ? 30 : 36, on ? COL.teal : COL.ink, 'center', true, cap(cw - 16));
      P.lines(a.desc, r.x + r.w / 2, r.y + 108, lang === 'zh' ? (n > 2 ? 20 : 25) : 25, COL.sub, 'center', false, lang === 'zh' ? 0 : 29, cap(cw - 16));
      app.buttons.push({ id: 'act:' + id, rect: { x: r.x + P.tx, y: r.y + P.ty, w: r.w, h: r.h } });
    });
  }
  if (replayTutorial) {
    button(P, app, 'tutorial', { x: 220, y: 1064, w: 310, h: 64 }, t('intro.tutorial'), { fill: COL.panel, color: COL.ink, size: 27 });
  }
  const hb = app.pressedId === 'start' ? 1 : beat(app.time, 2);
  around(P, 375, 1210, hb, hb, 0, () => button(P, app, 'start', { x: 60, y: 1150, w: 630, h: 120 }, t('intro.start'), { fill: COL.teal, size: 44 }));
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
  if (c.icon) {
    const relief = c.icon === 'relief', y = view.y + 87, k = 0.82 + 0.18 * pop(c.t);
    const w = Math.min(578, 164 + P.measure(c.text, 36, true)), x = (W - w) / 2;
    around(P, 375, y, k, k, 0, () => {
      P.box(x, y - 46, w, 92, 46, '#F6FAE6', COL.outline, 4);
      if (relief) reactionIcon(P, 'relief', x + 54, y - 6, 138);
      else icon(P, 'note', x + 59, y, 76);
      P.text(c.text, x + 124, y, 36, COL.teal, 'left', true, w - 150);
    });
    P.setAlpha(1);
    return;
  }
  confetti(P, 375, cy, c.t, 26 + c.stars * 10, 620);
  for (let i = 0; i < c.stars; i++) {
    const k = c.t - i * 0.1, r = 46 * pop(k), x = 375 + (i - (c.stars - 1) / 2) * 120;
    if (r > 0) around(P, x, cy - 84, 1, 1, -1.2 * Math.max(0, 1 - k / 0.3), () => starShape(P, x, cy - 84, r, '#F0B347', '#FFFFFF'));
  }
  if (c.t > 0.08) {
    const y = cy + (c.stars ? 10 : -20), s = Math.max(0.01, pop(c.t - 0.08)), ox = 8 * Math.exp(-c.t * 3) * Math.sin(c.t * 16);   // 弹出来，左右晃两下
    around(P, 375, y, s, s, 0, () => bigText(P, c.text, 375 + ox, y, 64, c.stars ? COL.amber : COL.teal, 680));
  }
  P.setAlpha(1);
}

// ---------- 结算（E3 / E7） ----------
export function drawResult(P, app, info, save, d, time) {
  if (endingPage(P, app, d, null, info, save)) return;
  pageBg(P, d);
  P.translate(d.ox, blockTop(d));
  const win = info.result === 'win';
  P.text(win ? (info.allClear ? t('res.all', { n: LEVELS.length }) : t('res.win')) : t('res.lazy'), 375, 120, win ? (info.allClear ? 60 : 80) : 48, win ? COL.teal : COL.coral, 'center', true, cap(690));
  if (!P.image(M[win ? 'e3' : 'e7'].src, 75, 180, 600, 300)) P.box(75, 180, 600, 300, 24, '#E9E4D8');
  P.box(75, 180, 600, 300, 4, null, COL.line, 2);
  if (win) resultShop(P,app,save);
  if (win) P.text(upcoming(app.levelIndex+1),375,498,23,COL.sub,'center',true,630);
  button(P,app,'shop',{x:485,y:30,w:205,h:60},t('shop.title'),{fill:COL.teal,size:22});
  if (win && rewardedAvailable() && info.coins > 0 && !info.coinsDoubled) button(P,app,'doubleCoins',{x:515,y:937,w:165,h:50},'×2',{size:26,ad:true});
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
  if (win && age < 0.72) { P.setAlpha(1-age/.72); confetti(P,375,555,age*.55,22,260); P.setAlpha(1); }
  P.translate(0, 0);
}

// ---------- 覆盖层 ----------
export function drawPause(P, app, d) {
  fullRect(P, d, 'rgba(40,24,18,0.55)');
  // 第一天：重上一次课（原来在开场说明页上）。其余几天没有课
  const lesson = app.game && app.game.lv.lesson === 1 && app.overlay === 'pause', dy = lesson ? 128 : 0;
  const h = 520 + dy, top = Math.round(d.H / 2 - h / 2);
  P.translate(d.ox, top);
  card(P, { x: 95, y: 0, w: 560, h }, { fill: CREAM, stroke: COL.outline, edge: COL.outline, lw: 4, radius: 44, depth: 9 });
  pageTitle(P, t('pause.title'), 82, 60, 480);
  button(P, app, 'resume', { x: 140, y: 150, w: 470, h: 116 }, t('pause.resume'), { fill: BTN.green, size: 46 });
  if (lesson) button(P, app, 'tutorial', { x: 140, y: 294, w: 470, h: 100 }, t('intro.tutorial'), { fill: BTN.light, size: 34 });
  button(P, app, 'quit', { x: 140, y: 294 + dy, w: 470, h: 100 }, t('calendar'), { fill: BTN.light, size: 38 });
  P.text(t('pause.auto'), 375, h - 52, 24, COL.sub, 'center', true, 500);
  P.translate(0, 0);
}

// 开局：画面上方亮出今天的主角（新角色那天只有他；加难的天是加难的几个，带 ↑；其余是今天在场的所有人），不写字、不停表
function themeOf(g) {
  const lv = g.lv;
  if (lv.newRoute) return [lv.newRoute];
  if (lv.lesson === 5) return ['dark'];
  if (lv.mods) return lv.mods;
  return ['boss', 'cleaner', 'juan', 'hr', 'dark'].filter(k => (k === 'boss' ? g.boss : k === 'dark' ? g.dark : g[k]));
}
export function drawOpening(P, g, d, age) {
  const L = layoutFor(d, g.lv), who = themeOf(g), up = !!g.lv.mods && !g.lv.newRoute;
  const one = who.length === 1, size = one ? 230 : Math.min(150, Math.floor(640 / who.length) - 14), gap = 14;
  const k = pop(age);
  if (k <= 0) return;
  // 第一天"看"按钮还没出来：亮一下就淡出；其余天停 1 秒，缩成小头像飞进对应的按钮
  const spots = Game.shows(g, 'look') ? badgeSpots(L, g) : {};
  const f = Math.max(0, Math.min(1, (age - FLY_AT) / FLY_DUR)), e = f * f * (3 - 2 * f);
  const fade = Math.max(0, Math.min(1, (C.OPENING - age) / 0.35));
  P.translate(d.ox, 0);
  const total = who.length * size + (who.length - 1) * gap, x0 = 375 - total / 2, y = L.view.y + 24;
  who.forEach((n, i) => {
    const spot = spots[n], cx0 = x0 + i * (size + gap) + size / 2, cy0 = y + size / 2;
    if (spot ? f >= 1 : fade <= 0) return;
    const q = spot ? e : 0, s = size * k + (spot ? (spot.s - size) * q : 0);
    const cx = cx0 + (spot ? (spot.x - cx0) * q : 0), cy = cy0 + (spot ? (spot.y - cy0) * q : 0);
    P.setAlpha(spot ? 1 : fade);
    face(P, n, cx, cy, s, q);
    if (up && f <= 0) {
      const bx = cx + s / 2 - 8, by = cy - s / 2 + 8;
      P.circle(bx, by, 22 * k, COL.coral, COL.outline, 3); P.text('↑', bx, by + 1, 28 * k, '#FFFFFF', 'center', true);
    }
    P.setAlpha(1);
  });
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
const shopGroups = [['a','b','c'],['case','charm'],['sheet','sticker','note']];
const shopTabs = ['desk','phone','pc'];
function newlyAffordable(save,i) {
  return i.day <= save.unlocked && !save.owned[i.id] && !save.shopSeen[i.id] && i.price <= save.coins;
}
function upcoming(day) {
  const n = [7,10,13,19,25,31].find(n => n > day);
  if (!n) return '';
  const count = catalog.filter(i=>i.day===n).length;
  const event = n===7 ? '?  +  ' : '';
  return t('shop.day',{n})+'   '+event+(count ? t('shop.title')+' ×'+count : t('shop.pets')+' ×3');
}
function itemArt(P, id, x, y, size) {
  const item = itemById[id];
  if (item?.color) {
    P.box(x + size*.16,y + size*.1,size*.68,size*.8,12,item.color,COL.ink,3);
  } else P.image(decorPath(id),x,y,size,size);
}
function deskObjects(P, equip, x, y, w, h, time) {
  for (const [slot,px,py,scale] of [['a',.62,.36,.17],['b',.30,.82,.13],['c',.84,.81,.13]]) {
    let id = equip?.[slot];
    if (!id) continue;
    if (['fan','lucky','cat'].includes(id) && Math.floor(time*(id === 'fan' ? 5 : 1.5))%2) id += '-2';
    const size = w*scale;
    P.image(decorPath(id),x+w*px-size/2,y+h*py-size/2,size,size);
    if (id === 'calendar') P.text(String(equip.day || 1),x+w*px,y+h*py+size*.12,size*.22,COL.ink,'center',true);
  }
}
function drawWorkSurface(P,app,eq,view) {
  P.image(app.sheetKey(view),view.x,view.y,view.w,view.h);
  if (eq.sheet) {
    P.setAlpha(.22); P.rect(view.x,view.y,view.w,view.h,itemById[eq.sheet].color); P.setAlpha(1);
  }
  if (eq.note) itemArt(P,'note',view.x+15,view.y+18,63);
  if (eq.sticker) itemArt(P,eq.sticker,view.x+view.w-82,view.y+view.h-80,66);
}
function decorPreview(P,app,save,selected,x,y,w,h,tab) {
  const eq = {...save.equip};
  if (selected) eq[selected.slot] = selected.id;
  const view = {x,y,w,h};
  if (tab===2) { drawWorkSurface(P,app,eq,view); return; }
  if (tab===1) {
    const crop = {x:27,y:eq.charm==='paw' && selected?.slot!=='case' ? 846 : 317,w:1040,h:h*1040/w};
    phoneLayer(P,M.b1.src,wholeDesk,crop,view);
    phoneLayer(P,M.videos[0],M.b1_hand.screen,crop,view);
    paintPhoneLayers(P,eq,crop,view);
    return;
  }
  P.imageSub(M.b1.src,0,0,M.b1.w,M.b1.deskBottom,x,y,w,h);
  deskObjects(P,eq,x,y,w,h,0);
}
function priceAction(save, i) {
  if (save.owned[i.id]) return '✓';
  if (save.coins < i.price) return '☆  ' + (i.price-save.coins);
  return '●  ' + i.price;
}
export function drawShop(P, app, save, d) {
  pageBg(P,d); P.translate(d.ox,blockTop(d));
  button(P,app,'shop-back',{x:30,y:44,w:150,h:86},'‹ '+t('back'),{fill:BTN.light,size:32,radius:34});
  pageTitle(P,t('shop.title'),90,56,330);
  const cw = Math.max(150, P.measure(String(save.coins),36,true)+100);
  card(P,{x:720-cw,y:54,w:cw,h:70},{radius:35});
  coinText(P,save.coins,720-cw/2,89,36,TITLE_INK,'center');
  const selected = itemById[app.preview];
  card(P,{x:38,y:160,w:674,h:276},{stroke:COL.outline,edge:COL.outline,radius:22});
  decorPreview(P,app,save,selected,50,170,650,255,app.shopTab);
  if (app.shopTab===0) {
    for (const [slot,x,y] of [['a',450,261],['b',245,379],['c',597,379]]) {
      if (!save.equip[slot]) { P.circle(x,y,26,'rgba(255,255,255,0.75)',BTN.green,3); P.text('+',x,y-2,40,BTN.green,'center',true); }
      app.buttons.push({id:'slot:'+slot,rect:{x:x-50+P.tx,y:y-40+P.ty,w:100,h:80}});
    }
  }
  segmented(P,app,{x:38,y:462,w:674,h:84},[0,1,2],app.shopTab,k=>'tab:'+k,k=>t('shop.'+shopTabs[k]),
    (k)=>catalog.some(i=>shopGroups[k].includes(i.slot) && newlyAffordable(save,i)));
  const items = catalog.filter(i => app.shopSlot ? i.slot===app.shopSlot : shopGroups[app.shopTab].includes(i.slot));
  items.forEach((i,k) => {
    const r = {x:38+(k%4)*170,y:574+Math.floor(k/4)*178,w:154,h:160}, sel = i.id === app.preview;
    const dy = cardButton(P,app,'preview:'+i.id,r,{fill:sel?'#FFE3B6':CARD,stroke:sel?BTN.gold:CARD_EDGE,lw:sel?5:3,radius:24});
    const y = r.y + dy, locked = i.day > save.unlocked;
    P.setAlpha(locked ? .30 : 1);
    itemArt(P,i.id,r.x+32,y+8,90); P.setAlpha(1);
    if (locked) P.text(t('shop.day',{n:i.day}),r.x+77,y+128,26,COL.faint,'center',true,136);
    else if (save.equip[i.slot] === i.id) P.text('✓',r.x+77,y+128,34,BTN.green,'center',true);
    else if (save.owned[i.id]) P.text('◇',r.x+77,y+128,30,COL.sub,'center',true);
    else coinText(P,i.price,r.x+77,y+128,28,TITLE_INK,'center');
  });
  if (selected) {
    P.text(t('decor.'+selected.id),375,1122,38,COL.ink,'center',true,600);
    if (selected.day <= save.unlocked) button(P,app,'buy',{x:165,y:1164,w:420,h:104},priceAction(save,selected),{fill:save.owned[selected.id]||save.coins>=selected.price?BTN.green:BTN.grey,size:44});
  }
  P.translate(0,0);
}
function resultShop(P,app,save) {
  const i = itemById[app.preview] || recommend(save);
  if (!i) return;
  const preview = !!app.preview;
  decorPreview(P,app,save,preview ? i : null,75,182,600,183,preview ? shopGroups.findIndex(slots=>slots.includes(i.slot)) : 0);
  P.box(75,365,600,112,14,COL.panel,COL.line,2);
  itemArt(P,i.id,94,369,94);
  app.buttons.push({id:'preview:'+i.id,rect:{x:75+P.tx,y:182+P.ty,w:600,h:292}});
  P.text(t('decor.'+i.id),205,402,29,COL.ink,'left',true,cap(215));
  P.box(205,436,180,12,6,COL.line);
  if (save.coins) P.box(205,436,Math.min(1,save.coins/i.price)*180,12,6,COL.teal);
  button(P,app,preview?'buy':'preview:'+i.id,{x:440,y:382,w:210,h:70},priceAction(save,i),{fill:COL.teal,size:30});
  if (!save.owned.plant && i.id==='plant' && app.time-app.result.at>1.05) drawHand(P,preview?542:105,444,Math.floor(app.time*2)%2,.30);
}
