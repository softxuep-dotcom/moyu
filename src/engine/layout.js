// 自适应布局：逻辑宽 750，高度随屏幕变长（Phaser.Scale.EXPAND），不留黑边。
// 游戏画面：顶栏贴安全区上沿，按钮贴安全区下沿，多出来的高度先给中间的游戏画面，再给按钮。
// 其他页面（日历、开场、结算、被抓…）是 750×1334 的一块，在安全区里垂直居中，背景铺满全屏。

import { portal } from '../platform.js';

export const BASE_W = 750;
export const BASE_H = 1334;

let probe = null;
// 网页：读 CSS 的 env(safe-area-inset-*)（刘海、底部横条）。微信小游戏版以后换成胶囊按钮 + safeArea。
function cssInsets() {
  if (typeof document === 'undefined' || !document.body) return { top: 0, bottom: 0 };
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
      + 'padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);';
    document.body.appendChild(probe);
  }
  const cs = window.getComputedStyle(probe);
  return { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
}

export function screenDims(scene) {
  const W = scene.scale.width, H = scene.scale.height;
  const k = H / (window.innerHeight || H); // CSS 像素 → 逻辑像素
  const mini = globalThis.__MOYU_MINIGAME__;
  const safe = mini?.info.safeArea;
  const ins = safe ? {top: Math.max(safe.top, mini.capsule?.bottom || 0), bottom: Math.max(0, window.innerHeight - safe.bottom)} : cssInsets();
  const wide = portal === 'poki' && W >= 1550 && W > H;
  const playOx = Math.round((W - (wide ? 1500 : BASE_W)) / 2);
  return { W, H, wide, playOx, ox: Math.round((W - BASE_W) / 2), safeTop: ins.top * k, safeBottom: ins.bottom * k };
}

// 750×1334 的整块页面在安全区里居中时的上边距
export function blockTop(d, h = BASE_H) {
  return Math.round(d.safeTop + Math.max(0, (d.H - d.safeTop - d.safeBottom - h) / 2));
}

// 游戏画面的布局
export function playLayout(d, lv) {
  let extra = Math.max(0, d.H - BASE_H - d.safeTop - d.safeBottom);
  let viewExtra = Math.min(extra, 140); extra -= viewExtra;
  const ctrlExtra = Math.min(extra, 80); extra -= ctrlExtra;
  viewExtra += Math.min(extra, 150);          // 画面最高 1150，再多就留在按钮下面
  const hudY = Math.round(d.safeTop);
  const view = { x: 0, y: hudY + 150, w: BASE_W, h: 860 + viewExtra };
  const ctrlTop = view.y + view.h;
  const peekH = Math.round(112 + ctrlExtra * 0.35), toggleH = Math.round(120 + ctrlExtra * 0.35);
  const peekY = Math.round(ctrlTop + 26 + ctrlExtra * 0.1);
  const L = {
    hudY, view, ctrlTop,
    ctrlBottom: d.H,
    pause: { x: 650, y: hudY + 18, w: 82, h: 74 },
    peeks: {},
    toggle: { x: 60, y: peekY + peekH + 24, w: 630, h: toggleH },
  };
  const n = lv.peeks.length, gap = 20, total = 630;
  const w = (total - gap * (n - 1)) / n;
  lv.peeks.forEach((p, i) => { L.peeks[p] = { x: 60 + i * (w + gap), y: peekY, w, h: peekH }; });
  if (d.wide) {
    L.wide = true;
    view.h = Math.min(1100, d.H - view.y - 40);
    L.ctrlTop = Math.round(d.H * 0.43);
    for (const rect of [...Object.values(L.peeks), L.toggle]) {
      rect.x += 775;
      rect.y += L.ctrlTop - ctrlTop;
    }
  }
  return L;
}

// 背景图铺满画面（按高度缩放，左右按重点位置裁）。focusX：0 靠左，0.5 居中，1 靠右
export function bgFit(meta, view, focusX = 0.5) {
  const s = view.h / meta.h;
  const visW = Math.min(meta.w, view.w / s);
  const sx = (meta.w - visW) * focusX;
  return {
    s, sx, visW,
    x: px => view.x + (px - sx) * s,
    y: py => view.y + py * s,
  };
}
