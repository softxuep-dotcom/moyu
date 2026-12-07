// 画笔：每帧"重画一遍"的写法，底下用 Phaser 的对象池实现。
// 原来的 Canvas 绘图代码几乎可以逐行搬过来；Phaser 负责缩放、WebGL、输入和加载。
//
// 做法：每帧开始 begin()，按顺序调用 rect/box/text/image…，每次调用占用池里的下一个对象并给一个递增的深度，
// 所以后画的盖在先画的上面；帧末 end() 把这一帧没用到的对象隐藏。连续的形状画进同一个 Graphics。
// 小动画：push(cx, cy, sx, sy, rot) … pop() 之间画的东西绕 (cx, cy) 缩放、旋转（弹一下、晃一晃）。
// 只改看到的样子，按钮的点击区不变；不能嵌套。
// 文字只跟着挪位置和缩放，不转：Phaser 4 里转过的文字压在别的字上，会有半个三角形掉到下面去（2026-12-07 试出来的）。
import Phaser from 'phaser';
import { lang } from '../text/index.js';

export const FONT = lang === 'zh'
  ? '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif'
  : '"Nunito","Segoe UI",system-ui,-apple-system,Roboto,"Helvetica Neue",Arial,sans-serif';

const colorCache = new Map();
// '#RRGGBB' / '#RGB' / 'rgba(r,g,b,a)' / 'rgb(r,g,b)' → { c: 0xRRGGBB, a }
export function parseColor(css) {
  let v = colorCache.get(css);
  if (v) return v;
  let c = 0, a = 1;
  if (css[0] === '#') {
    let hex = css.slice(1);
    if (hex.length === 3) hex = hex.split('').map(ch => ch + ch).join('');
    c = parseInt(hex.slice(0, 6), 16);
  } else {
    const m = css.match(/rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(',').map(x => parseFloat(x));
      c = ((p[0] & 255) << 16) | ((p[1] & 255) << 8) | (p[2] & 255);
      if (p.length > 3) a = p[3];
    }
  }
  v = { c, a, hex: '#' + c.toString(16).padStart(6, '0') };
  colorCache.set(css, v);
  return v;
}

export class Painter {
  constructor(scene) {
    this.scene = scene;
    this.gPool = []; this.tPool = []; this.iPool = [];
    this.textResolution = 1;
    this.measureCtx = document.createElement('canvas').getContext('2d');
    this.begin();
  }

  // ---------- 帧 ----------
  begin() {
    this.depth = 0; this.gi = 0; this.ti = 0; this.ii = 0;
    this.cur = null; this.alpha = 1; this.tx = 0; this.ty = 0; this.xf = null; this.gx = 0; this.gy = 0;
  }
  end() {
    for (let i = this.gi; i < this.gPool.length; i++) if (this.gPool[i].visible) { this.gPool[i].clear(); this.gPool[i].setVisible(false); }
    for (let i = this.ti; i < this.tPool.length; i++) if (this.tPool[i].visible) this.tPool[i].setVisible(false);
    for (let i = this.ii; i < this.iPool.length; i++) if (this.iPool[i].visible) this.iPool[i].setVisible(false);
  }
  setAlpha(a) { this.alpha = a; }
  translate(x, y) { this.tx = x; this.ty = y; this.gx = x - (this.xf ? this.xf.px : 0); this.gy = y - (this.xf ? this.xf.py : 0); }
  // 形状画进一个摆在 (cx, cy) 的 Graphics（坐标减掉中心），文字和图片自己算位置、缩放和角度
  push(cx, cy, sx = 1, sy = sx, rot = 0) {
    this.cur = null;
    const px = cx + this.tx, py = cy + this.ty;
    this.xf = { px, py, sx, sy, rot, c: Math.cos(rot), n: Math.sin(rot) };
    this.gx = this.tx - px; this.gy = this.ty - py;
  }
  pop() { this.cur = null; this.xf = null; this.gx = this.tx; this.gy = this.ty; }
  // 世界坐标 (x, y) 在当前变换下画到哪
  map(x, y) {
    const f = this.xf;
    if (!f) return [x, y];
    const lx = (x - f.px) * f.sx, ly = (y - f.py) * f.sy;
    return [f.px + f.c * lx - f.n * ly, f.py + f.n * lx + f.c * ly];
  }
  setTextResolution(r) {
    this.textResolution = r;
    for (const t of this.tPool) t.setResolution(r);
  }

  g() {
    if (!this.cur) {
      let gr = this.gPool[this.gi];
      if (!gr) { gr = this.scene.add.graphics(); this.gPool.push(gr); }
      this.gi++;
      gr.clear(); gr.setVisible(true); gr.setDepth(this.depth++);
      const f = this.xf;
      if (f) { gr.setPosition(f.px, f.py); gr.setScale(f.sx, f.sy); gr.setRotation(f.rot); }
      else if (gr.x || gr.y || gr.rotation || gr.scaleX !== 1 || gr.scaleY !== 1) { gr.setPosition(0, 0); gr.setScale(1); gr.setRotation(0); }
      this.cur = gr;
    }
    return this.cur;
  }
  fill(css, extraAlpha) {
    const p = parseColor(css);
    this.g().fillStyle(p.c, p.a * this.alpha * (extraAlpha == null ? 1 : extraAlpha));
    return this.cur;
  }
  stroke(css, lw) {
    const p = parseColor(css);
    this.g().lineStyle(lw || 2, p.c, p.a * this.alpha);
    return this.cur;
  }

  // ---------- 形状 ----------
  rect(x, y, w, h, fill) {
    if (w <= 0 || h <= 0) return;
    this.fill(fill).fillRect(x + this.gx, y + this.gy, w, h);
  }
  box(x, y, w, h, r, fill, stroke, lw) {
    if (w <= 0 || h <= 0) return;
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    x += this.gx; y += this.gy;
    if (fill) { const g = this.fill(fill); r > 0 ? g.fillRoundedRect(x, y, w, h, r) : g.fillRect(x, y, w, h); }
    if (stroke) { const g = this.stroke(stroke, lw); r > 0 ? g.strokeRoundedRect(x, y, w, h, r) : g.strokeRect(x, y, w, h); }
  }
  circle(x, y, r, fill, stroke, lw) {
    x += this.gx; y += this.gy;
    if (fill) this.fill(fill).fillCircle(x, y, r);
    if (stroke) this.stroke(stroke, lw).strokeCircle(x, y, r);
  }
  ellipse(x, y, rx, ry, fill) {
    this.fill(fill).fillEllipse(x + this.gx, y + this.gy, rx * 2, ry * 2, 48);
  }
  poly(points, fill) {
    const pts = points.map(p => ({ x: p[0] + this.gx, y: p[1] + this.gy }));
    this.fill(fill).fillPoints(pts, true, true);
  }
  arc(x, y, r, a0, a1, css, lw) {
    const g = this.stroke(css, lw);
    g.beginPath(); g.arc(x + this.gx, y + this.gy, r, a0, a1, false); g.strokePath();
  }
  line(x0, y0, x1, y1, css, lw) {
    this.stroke(css, lw).lineBetween(x0 + this.gx, y0 + this.gy, x1 + this.gx, y1 + this.gy);
  }

  // ---------- 文字 ----------
  measure(str, px, bold) {
    this.measureCtx.font = (bold ? 'bold ' : 'normal ') + px + 'px ' + FONT;
    return this.measureCtx.measureText(str).width;
  }
  // 字太长时缩小到能放进 maxW 的字号
  fit(str, px, maxW, bold) {
    const w = this.measure(str, px, bold);
    return w > maxW ? Math.max(8, Math.floor(px * maxW / w)) : px;
  }
  // (x, y) 是文字基线中线；align: left | center | right。给了 maxW 就自动缩小。返回文字宽度
  // stroke / sw：描边颜色和粗细（大标题用同色描边加粗）
  text(str, x, y, px, color, align, bold, maxW, stroke, sw) {
    str = String(str);
    if (maxW) px = this.fit(str, px, maxW, bold);
    this.cur = null;
    let t = this.tPool[this.ti];
    if (!t) {
      t = this.scene.add.text(0, 0, '', { fontFamily: FONT });
      t.setResolution(this.textResolution);
      this.tPool.push(t);
    }
    this.ti++;
    const p = parseColor(color);
    const sp = stroke ? parseColor(stroke) : null;
    const key = px + '|' + (bold ? 1 : 0) + '|' + p.hex + (sp ? '|' + sp.hex + sw : '');
    if (t._key !== key) {
      t.setStyle({ fontFamily: FONT, fontSize: px + 'px', fontStyle: bold ? 'bold' : 'normal', color: p.hex,
        stroke: sp ? sp.hex : '#000000', strokeThickness: sp ? sw || 4 : 0 });
      t._key = key;
    }
    if (t.text !== str) t.setText(str);
    const ox = align === 'center' ? 0.5 : align === 'right' ? 1 : 0;
    t.setOrigin(ox, 0.5);
    const f = this.xf, [wx, wy] = this.map(x + this.tx, y + this.ty);
    t.setPosition(wx, wy);
    if (f) t.setScale(f.sx, f.sy); else if (t.scaleX !== 1 || t.scaleY !== 1) t.setScale(1);
    t.setAlpha(p.a * this.alpha);
    t.setVisible(true);
    t.setDepth(this.depth++);
    return t.width;
  }
  // 多行文字，(x, cy) 是整段的垂直中心
  lines(str, x, cy, px, color, align, bold, lh, maxW) {
    const arr = String(str).split('\n');
    if (maxW) px = Math.min(...arr.map(l => this.fit(l, px, maxW, bold)));
    lh = lh || px * 1.45;
    const top = cy - (arr.length - 1) * lh / 2;
    arr.forEach((l, i) => this.text(l, x, top + i * lh, px, color, align, bold));
  }

  // ---------- 图片 ----------
  has(key) { return !!key && this.scene.textures.exists(key); }
  texSize(key) {
    if (!this.has(key)) return null;
    const f = this.scene.textures.getFrame(key);
    return { w: f.width, h: f.height };
  }
  claimImage(key) {
    this.cur = null;
    let im = this.iPool[this.ii];
    if (!im) { im = this.scene.add.image(0, 0, key); im.setOrigin(0, 0); this.iPool.push(im); }
    this.ii++;
    if (im.texture.key !== key) im.setTexture(key);
    im.setVisible(true); im.setDepth(this.depth++); im.setAlpha(this.alpha);
    im.setRotation(this.xf ? this.xf.rot : 0);
    return im;
  }
  // 图片左上角（贴图原点）放到 (x, y)，缩放 (kx, ky)；有变换时一起算进去
  place(im, x, y, kx, ky) {
    const f = this.xf, [wx, wy] = this.map(x, y);
    im.setScale(kx * (f ? f.sx : 1), ky * (f ? f.sy : 1));
    im.setPosition(wx, wy);
  }
  // 整张图画进 (dx, dy, dw, dh)
  image(key, dx, dy, dw, dh) {
    if (!this.has(key)) return false;
    const im = this.claimImage(key);
    im.setCrop();
    this.place(im, dx + this.tx, dy + this.ty, dw / im.frame.width, dh / im.frame.height);
    return true;
  }
  // 原图的 (sx, sy, sw, sh) 这一块画进 (dx, dy, dw, dh)
  imageSub(key, sx, sy, sw, sh, dx, dy, dw, dh) {
    if (!this.has(key) || sw <= 0 || sh <= 0) return false;
    const im = this.claimImage(key);
    const kx = dw / sw, ky = dh / sh;
    im.setCrop(sx, sy, sw, sh);
    this.place(im, dx + this.tx - sx * kx, dy + this.ty - sy * ky, kx, ky);
    return true;
  }
}

// 一次性生成的渐变贴图（Graphics 不支持渐变）：竖直线性渐变、径向暗角
export function makeGradientTextures(scene) {
  if (!scene.textures.exists('grad-v')) {
    const t = scene.textures.createCanvas('grad-v', 4, 256);
    const ctx = t.getContext();
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(20,22,30,1)'); g.addColorStop(1, 'rgba(20,22,30,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 4, 256);
    t.refresh();
  }
  if (!scene.textures.exists('vignette')) {
    const t = scene.textures.createCanvas('vignette', 256, 256);
    const ctx = t.getContext();
    const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 182);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    t.refresh();
  }
}

export { Phaser };
