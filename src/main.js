// 熬到六点 —— 入口
// 适配沿用 survios2：Phaser.Scale.EXPAND，逻辑基准 750×1334，屏幕更长时画面往外扩，不留黑边。
import Phaser from 'phaser';
import { MainScene } from './scenes/MainScene.js';
import { installDisplayResolution } from './engine/displayResolution.js';

import { initPlatform, portal } from './platform.js';

async function boot() {
  await initPlatform();
  const mini = globalThis.__MOYU_MINIGAME__;
  const game = new Phaser.Game({
    type: mini ? (mini.webgl ? Phaser.WEBGL : Phaser.CANVAS) : Phaser.AUTO,
    ...(mini ? {canvas: mini.canvas, context: mini.context, customEnvironment: true, audio: {noAudio: true}} : {}),
    loader: { imageLoadType: 'HTMLImageElement' },
    parent: 'game',
    width: 750,
    height: 1334,
    backgroundColor: '#F4F1EA',
    antialiasGL: (Number(window.devicePixelRatio) || 1) < 2,
    input: { activePointers: 3, ...(mini ? {mouse: false, touch: {capture: true}} : {}) },
    scale: {
      mode: portal === 'poki' ? Phaser.Scale.FIT : Phaser.Scale.EXPAND,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [MainScene],
  });

  // 画布按手机物理像素渲染，文字不发虚（见 engine/displayResolution.js）
  const installRenderQuality = () => installDisplayResolution(game);
  if (game.renderer && game.scale.canvas) installRenderQuality();
  else game.events.once(Phaser.Core.Events.READY, installRenderQuality);

  window.__game = game;
}
boot();
