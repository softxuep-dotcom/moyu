// 唯一的场景：加载素材，之后每帧推进游戏并重画整屏
import Phaser from 'phaser';
import { Painter, makeGradientTextures } from '../engine/painter.js';
import { screenDims } from '../engine/layout.js';
import { getRenderScale, onRenderScaleChange } from '../engine/displayResolution.js';
import { allImagePaths, drawLoading } from '../ui/render.js';
import { createApp } from '../app.js';

const textResolution = () => Phaser.Math.Clamp(getRenderScale(), 1, 3);

import { loaded, readSave, FEATURES } from '../platform.js';

export class MainScene extends Phaser.Scene {
  constructor() { super('main'); }

  preload() {
    this.painter = new Painter(this);
    this.painter.setTextResolution(textResolution());
    const bar = document.getElementById('bar');   // Poki：加载画面写在网页里（tools/poki-html.mjs）
    const showProgress = p => {
      if (bar) { bar.style.width = 30 + 70 * p + '%'; return; }
      this.painter.begin(); drawLoading(this.painter, screenDims(this), p); this.painter.end();
    };
    this.load.on('progress', showProgress);
    this.load.once('complete', () => this.load.off('progress', showProgress));
    showProgress(0);
    // Poki 新玩家：先只加载第一天要用的图，其余进游戏后再补
    let saved = null;
    try { saved = readSave(); } catch (e) { /* 无痕模式读不到，当新玩家 */ }
    this.later = FEATURES.instantStart && !saved ? allImagePaths() : [];
    for (const src of allImagePaths(this.later.length > 0)) this.load.image(src, src);
  }

  create() {
    makeGradientTextures(this);
    this.painter.setTextResolution(textResolution());
    onRenderScaleChange(() => this.painter.setTextResolution(textResolution()));
    this.ctrl = createApp(this, this.painter);
    loaded();
    const splash = document.getElementById('splash');
    if (splash) { splash.className = 'done'; setTimeout(() => splash.remove(), 300); }
    for (const src of this.later) if (!this.textures.exists(src)) this.load.image(src, src);
    if (this.later.length) this.load.start();
    this.input.addPointer(2); // 多点触控：一只手指按住"看"，另一只手指还能操作
    this.input.on('pointerdown', p => this.ctrl.pointerDown(p));
    this.input.on('pointermove', p => this.ctrl.pointerMove(p));
    this.input.on('pointerup', p => this.ctrl.pointerUp(p, false));
    this.input.on('pointerupoutside', p => this.ctrl.pointerUp(p, false));
    this.game.events.on(Phaser.Core.Events.HIDDEN, () => this.ctrl.onHidden());
    this.game.events.on(Phaser.Core.Events.VISIBLE, () => this.ctrl.onVisible());
  }

  update(time, delta) {
    this.ctrl.tick(Math.min(0.05, delta / 1000));
    this.ctrl.draw();
  }
}
