// 高清渲染（沿用 survios2 的做法）：画布像素与屏幕物理像素对齐，逻辑坐标（750×1334 EXPAND）保持不变。
// 原文件：E:/game/Vampire Survivors-like2/survios2/src/displayResolution.js。改动：去掉画质档位依赖，
// 网页按 high 预算、小游戏按 minigame 预算。
// 高清渲染：画布像素与屏幕物理像素对齐，逻辑坐标（720×1280 EXPAND）保持不变。
// Phaser 4 已移除 resolution 配置；EXPAND 模式下画布像素 = 逻辑尺寸，再由浏览器/小游戏宿主
// 用 CSS 拉伸到屏幕。手机 DPR 2–3 时 720 宽画布会被放大 1.6 倍左右，桌面横屏则被缩小，
// 文字和描边因此发虚。这里让画布像素等于物理像素（受像素预算约束），并在 WebGL 状态层
// 把默认帧缓冲（画布）的 viewport / scissor 按同一倍率换算；离屏 framebuffer 不受影响。
// 投影矩阵、相机、输入与所有 UI 布局仍然只看逻辑尺寸。
import Phaser from 'phaser';

// 像素预算：高档约 2560×1440，低档约 1280×1250；最大倍率限制极端 DPR/超大窗口的填充率开销。
// 小游戏无法按设备分档且真机多为中低端安卓，倍率上限放到 1.5（DPR 3 手机仅剩约 1.08 倍放大）。
const RESOLUTION_BUDGETS = Object.freeze({
  high: Object.freeze({ maxScale: 2, maxPixels: 3_700_000 }),
  minigame: Object.freeze({ maxScale: 1.5, maxPixels: 2_600_000 }),
  low: Object.freeze({ maxScale: 1.25, maxPixels: 1_600_000 }),
  // 小红书小工具性能预算：WebGL 绘制缓冲 DPR ≤1.5、约 200 万像素。
  minitool: Object.freeze({ maxScale: 1.5, maxPixels: 2_000_000 }),
});
const MIN_SCALE = 0.5;

// 自适应分辨率：只在持续掉帧且判定为 GPU 瓶颈时逐级降低画布倍率（相对基准倍率），
// 降档后若帧率没有改善立即撤回；稳定一段时间再试探回升。能稳 60 帧的设备始终停在第 0 档。
const ADAPTIVE_LEVELS = Object.freeze([1, 0.88, 0.78, 0.68]);
const ADAPT_WINDOW_FRAMES = 90;
const ADAPT_SLOW_MS = 1000 / 50;
const ADAPT_FAST_MS = 1000 / 57;
const ADAPT_GPU_SHARE = 0.6;
const ADAPT_RAISE_WINDOWS = 8;
const ADAPT_WARMUP_MS = 4000;

// baseScale：资源/文字应对齐的倍率（物理像素 / 逻辑像素）；canvasScale：画布实际倍率（可能被自适应压低）。
let baseScale = 1;
let canvasScale = 1;
let notifiedScale = 1;
let adaptiveLevel = 0;
let activeBudget = null;
let installedScale = null;
const listeners = new Set();

export function getRenderScale() {
  return baseScale;
}

export function getAdaptiveResolutionState() {
  return { baseScale, canvasScale, level: adaptiveLevel };
}

// 画质设置改变后重新选像素预算（开局 / 启动时调用）；预算未变则什么都不做。
export function refreshRenderBudget() {
  if (!installedScale || !activeBudget) return false;
  const next = resolveBudget();
  if (next === activeBudget) return false;
  activeBudget = next;
  installedScale.updateScale();
  return true;
}

export function onRenderScaleChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function searchParams() {
  try { return new URLSearchParams(globalThis.location?.search || ''); } catch (_) { return new URLSearchParams(); }
}

function resolveBudget() {
  if (import.meta.env.VITE_PORTAL === 'xiaohongshu') return RESOLUTION_BUDGETS.minitool;
  return globalThis.__MOYU_MINIGAME__ ? RESOLUTION_BUDGETS.minigame : RESOLUTION_BUDGETS.high;
}

// 小游戏构建把 globalThis 换成私有宿主作用域，devicePixelRatio 只挂在词法绑定的 window 上。
function devicePixelRatio() {
  const ratio = typeof window !== 'undefined' ? Number(window.devicePixelRatio) : 0;
  return Math.max(1, ratio || Number(globalThis.devicePixelRatio) || 1);
}

// 物理像素 / 逻辑像素。displaySize 是画布的 CSS 尺寸，DPR 换算到物理像素。
// 未触及预算时取精确值，画布像素与屏幕一一对应、浏览器不再二次重采样。
function computeRenderScale(scale, budget, forced) {
  const logicalW = scale.gameSize.width;
  const logicalH = scale.gameSize.height;
  if (!(logicalW > 0 && logicalH > 0)) return 1;
  if (forced > 0) return Phaser.Math.Clamp(forced, MIN_SCALE, 3);
  const dpr = devicePixelRatio();
  const physicalW = Math.round((scale.displaySize.width || logicalW) * dpr);
  let next = Math.min(physicalW / logicalW, budget.maxScale);
  const pixels = logicalW * logicalH * next * next;
  if (pixels > budget.maxPixels) next *= Math.sqrt(budget.maxPixels / pixels);
  return Phaser.Math.Clamp(next, MIN_SCALE, budget.maxScale);
}

// 把逻辑 [x, y, w, h]（GL 左下原点）换算成画布物理像素；边缘取整后相邻区域不留缝。
function toCanvasPixels(box, factor) {
  const x0 = Math.round(box[0] * factor);
  const y0 = Math.round(box[1] * factor);
  return [x0, y0, Math.round((box[0] + box[2]) * factor) - x0, Math.round((box[1] + box[3]) * factor) - y0];
}

function sameBox(a, b) {
  return !!a && !!b && a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

function patchGlStateForCanvasScale(renderer) {
  const wrapper = renderer.glWrapper;
  const gl = renderer.gl;
  // 实际下发给 GL 的值；wrapper.state 仍缓存 Phaser 期望的逻辑值。
  const applied = { viewport: null, scissor: null };
  const factor = () => {
    const framebuffer = wrapper.state.bindings.framebuffer;
    return !framebuffer || framebuffer.useCanvas ? canvasScale : 1;
  };
  const applyViewport = (force) => {
    const next = toCanvasPixels(wrapper.state.viewport, factor());
    if (force || !sameBox(next, applied.viewport)) {
      applied.viewport = next;
      gl.viewport(next[0], next[1], next[2], next[3]);
    }
  };
  const applyScissor = (force) => {
    const next = toCanvasPixels(wrapper.state.scissor.box, factor());
    if (force || !sameBox(next, applied.scissor)) {
      applied.scissor = next;
      gl.scissor(next[0], next[1], next[2], next[3]);
    }
  };

  wrapper.updateViewport = function updateViewport(state, force) {
    const viewport = state.viewport;
    if (!sameBox(viewport, this.state.viewport)) this.state.viewport = [viewport[0], viewport[1], viewport[2], viewport[3]];
    applyViewport(force);
  };
  wrapper.updateScissorBox = function updateScissorBox(state, force) {
    const box = state.scissor.box;
    if (!sameBox(box, this.state.scissor.box)) this.state.scissor.box = [box[0], box[1], box[2], box[3]];
    applyScissor(force);
  };
  // 在画布与离屏 framebuffer 之间切换时，同一组逻辑值对应的物理值不同，需要重新下发。
  const updateBindingsFramebuffer = wrapper.updateBindingsFramebuffer;
  wrapper.updateBindingsFramebuffer = function patchedUpdateBindingsFramebuffer(state, force) {
    const previous = this.state.bindings.framebuffer;
    updateBindingsFramebuffer.call(this, state, force);
    if (this.state.bindings.framebuffer !== previous) {
      applyViewport(false);
      applyScissor(false);
    }
  };
  // 原版用 drawingBufferHeight - height 计算整屏 scissor，画布放大后两者单位不同；
  // 整屏逻辑区域就是 [0, 0, width, height]。
  const resize = renderer.resize;
  renderer.resize = function patchedResize(width, height) {
    resize.call(this, width, height);
    wrapper.update({ scissor: { box: [0, 0, this.width, this.height] }, viewport: [0, 0, this.width, this.height] });
    return this;
  };
  return () => {
    applyViewport(true);
    applyScissor(true);
  };
}

// 帧间隔明显长于 CPU 耗时 → 浏览器在等 GPU；CPU 瓶颈时降分辨率没有用，不动。
function createAdaptiveController(game, applyLevel, maxLevel) {
  let frameStart = 0;
  let lastFrameStart = 0;
  let intervalSum = 0;
  let cpuSum = 0;
  let frames = 0;
  let discard = false;
  let warmupUntil = performance.now() + ADAPT_WARMUP_MS;
  let fastWindows = 0;
  let ceiling = 0;          // 回升失败后不再尝试的最高档
  let frozen = false;       // 降档无效（帧率上限 / CPU 瓶颈）后停止自适应
  let probe = null;         // { from, to, before, windows }

  const reset = (delay = ADAPT_WARMUP_MS) => {
    intervalSum = 0; cpuSum = 0; frames = 0; discard = false; fastWindows = 0;
    warmupUntil = performance.now() + delay;
  };
  const setLevel = (level) => {
    adaptiveLevel = level;
    applyLevel(level);
    reset(1200);
  };

  const evaluate = (interval, cpu) => {
    const slow = interval > ADAPT_SLOW_MS;
    if (probe) {
      probe.windows++;
      if (probe.to > probe.from) {
        // 刚降档：帧间隔没有缩短 8% 以上说明不是 GPU 瓶颈，撤回并冻结。
        if (interval > probe.before * 0.92) { probe = null; frozen = true; setLevel(adaptiveLevel - 1); return; }
        probe = null;
      } else if (slow) {
        // 刚回升又掉帧：退回原档，并且以后不再尝试高于原档。
        const back = probe.from;
        ceiling = back; probe = null; setLevel(back); return;
      } else if (probe.windows >= 2) probe = null;
    }
    if (slow && cpu < interval * ADAPT_GPU_SHARE && adaptiveLevel < maxLevel) {
      probe = { from: adaptiveLevel, to: adaptiveLevel + 1, before: interval, windows: 0 };
      setLevel(adaptiveLevel + 1);
      return;
    }
    fastWindows = interval < ADAPT_FAST_MS ? fastWindows + 1 : 0;
    if (fastWindows >= ADAPT_RAISE_WINDOWS && adaptiveLevel > ceiling) {
      probe = { from: adaptiveLevel, to: adaptiveLevel - 1, before: interval, windows: 0 };
      setLevel(adaptiveLevel - 1);
    }
  };

  game.events.on(Phaser.Core.Events.PRE_STEP, () => {
    frameStart = performance.now();
  });
  game.events.on(Phaser.Core.Events.POST_RENDER, () => {
    const now = performance.now();
    const interval = lastFrameStart ? frameStart - lastFrameStart : 0;
    lastFrameStart = frameStart;
    if (frozen || !interval || now < warmupUntil) return;
    // 切后台、广告、断点等造成的超长帧不代表渲染负载，整窗丢弃。
    if (interval > 250) discard = true;
    intervalSum += interval;
    cpuSum += now - frameStart;
    if (++frames < ADAPT_WINDOW_FRAMES) return;
    const avgInterval = intervalSum / frames;
    const avgCpu = cpuSum / frames;
    const skip = discard;
    intervalSum = 0; cpuSum = 0; frames = 0; discard = false;
    if (!skip) evaluate(avgInterval, avgCpu);
  });
  // 窗口尺寸/倍率变化后负载不同，重新开始判定。
  return { reset: () => { probe = null; frozen = false; ceiling = 0; reset(); } };
}

export function installDisplayResolution(game) {
  const renderer = game.renderer;
  if (!renderer || renderer.type !== Phaser.WEBGL || !renderer.glWrapper) return;
  const scale = game.scale;
  activeBudget = resolveBudget();
  installedScale = scale;
  const params = searchParams();
  const forced = Number(params.get('res')) || 0;
  const reapplyGlState = patchGlStateForCanvasScale(renderer);

  const syncCanvas = () => {
    baseScale = computeRenderScale(scale, activeBudget, forced);
    // 自适应只在基准倍率高于 1 时生效，且最低不低于 1（不比原先的逻辑分辨率更糊）。
    const factor = ADAPTIVE_LEVELS[adaptiveLevel] || 1;
    const target = baseScale > 1 ? Math.max(1, baseScale * factor) : baseScale;
    const width = Math.max(1, Math.round(scale.gameSize.width * target));
    const height = Math.max(1, Math.round(scale.gameSize.height * target));
    // GL 换算倍率取画布实际像素 / 逻辑宽度，保证 viewport 恰好铺满画布。
    canvasScale = width / scale.gameSize.width;
    // 画布像素随 gameSize 变化由 Phaser 重设为逻辑尺寸；这里统一改回物理尺寸。
    if (game.canvas.width !== width) game.canvas.width = width;
    if (game.canvas.height !== height) game.canvas.height = height;
  };

  let adaptive = null;
  const updateScale = scale.updateScale;
  scale.updateScale = function patchedUpdateScale() {
    updateScale.call(this);
    syncCanvas();
    // 逻辑尺寸不变、仅倍率变化（缩放浏览器、跨屏拖动）时 Phaser 不会再 resize 渲染器。
    reapplyGlState();
    adaptive?.reset();
    // 倍率变化不足 0.5% 时不通知，避免窗口细微抖动反复重建文字纹理。
    if (Math.abs(baseScale - notifiedScale) / notifiedScale >= 0.005) {
      notifiedScale = baseScale;
      for (const listener of listeners) listener(baseScale);
    }
  };
  scale.updateScale();
  notifiedScale = baseScale;
  renderer.resize(scale.gameSize.width, scale.gameSize.height);

  if (import.meta.env?.DEV) window.__resolution = getAdaptiveResolutionState;
  if (forced > 0 || params.get('adaptive') === '0') return;
  adaptive = createAdaptiveController(game, () => {
    syncCanvas();
    reapplyGlState();
  }, ADAPTIVE_LEVELS.length - 1);
}
