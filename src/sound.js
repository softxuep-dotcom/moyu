// 音效：WebAudio 为主（微信用 wx.createWebAudioContext），不行就退到微信的 InnerAudioContext。
// 声音由 tools/make_sfx.py 生成：Kenney 的 CC0 素材（可商用）加几个自己合成的。
import { portal } from './platform.js';

const NAMES = ['tap', 'count', 'near', 'heels', 'star', 'caught', 'revive', 'win', 'lazy'];
const MASTER = 0.9;
const GAP = 0.05;              // 同一个声音最短间隔（秒），防止连点糊成一片
const raw = new Map(), buffers = new Map(), lastAt = new Map();
let ctx = null, master = null, blocked = false, decoding = false;
let muted = false, paused = false, unlocked = false;
let pool = null;
const played = [];             // 调试用：最近放过的声音

const wxApi = () => (portal === 'wechat' ? globalThis.wx : null);
const url = name => 'sfx/' + name + '.mp3';
const now = () => Date.now() / 1000;

// 先把文件读进内存，等玩家第一次点屏幕再解码
export function initSound() {
  const api = wxApi();
  if (api) {
    try {
      const fs = api.getFileSystemManager();
      for (const n of NAMES) fs.readFile({ filePath: url(n), success: r => { raw.set(n, r.data); decodeAll(); }, fail() { /* 放的时候会退到 InnerAudioContext */ } });
      api.onAudioInterruptionEnd?.(resume);   // 来电、语音结束后恢复
    } catch (e) { /* 没有声音也能玩 */ }
    return;
  }
  if (typeof fetch !== 'function') return;
  for (const n of NAMES) fetch('./' + url(n)).then(r => (r.ok ? r.arrayBuffer() : null)).then(b => { if (b) { raw.set(n, b); decodeAll(); } }).catch(() => {});
}

function makeContext() {
  if (ctx || blocked) return;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    const c = new Ctor();
    if (!c.createGain || !c.createBufferSource || !c.decodeAudioData) throw new Error('incomplete WebAudio');
    master = c.createGain();
    master.gain.value = MASTER;
    master.connect(c.destination);
    ctx = c;
  } catch (e) { ctx = null; blocked = true; }
}

function decode(bytes) {
  return new Promise((ok, no) => {
    const p = ctx.decodeAudioData(bytes.slice(0), ok, no);
    if (p && p.then) p.then(ok, no);
  });
}
async function decodeAll() {
  if (!ctx || decoding) return;
  decoding = true;
  try {
    for (const n of NAMES) {
      if (!raw.has(n) || buffers.has(n)) continue;
      try { buffers.set(n, await decode(raw.get(n))); } catch (e) { raw.delete(n); /* 这一个退到 InnerAudioContext */ }
    }
  } finally { decoding = false; }
}

function resume() {
  if (!ctx || paused || muted) return;
  if (ctx.state === 'suspended' || ctx.state === 'interrupted') { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* 下次点击再试 */ } }
}

// 每次点屏幕都叫一下：第一次创建，之后顺便恢复被系统打断的声音
export function unlockSound() {
  unlocked = true;
  if (!muted) makeContext();
  resume();
  decodeAll();
}

// 微信里 WebAudio 用不了时的备用
function playNative(name, vol, rate) {
  const api = wxApi();
  if (!api?.createInnerAudioContext) return;
  try {
    if (!pool) pool = Array.from({ length: 6 }, () => ({ a: api.createInnerAudioContext(), until: 0 }));
    const v = pool.reduce((x, y) => (y.until < x.until ? y : x));
    if (v.until > now()) v.a.stop();
    v.a.src = url(name);
    v.a.volume = Math.min(1, vol * MASTER);
    v.a.playbackRate = rate;
    v.a.play();
    v.until = now() + 1.5;
  } catch (e) { /* 放不出来就算了 */ }
}

export function playSound(name, { vol = 1, rate = 1 } = {}) {
  if (muted || paused || !unlocked || !NAMES.includes(name)) return;   // 不在名单里的事件（刷视频、停电等）没有声音
  const t = now();
  if (t - (lastAt.get(name) || 0) < GAP) return;
  lastAt.set(name, t);
  played.push(name); if (played.length > 40) played.shift();
  resume();
  const buf = buffers.get(name);
  if (ctx && buf && (ctx.state === undefined || ctx.state === 'running')) {
    try {
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf;
      if (src.playbackRate) src.playbackRate.value = rate;
      g.gain.value = vol;
      src.connect(g); g.connect(master);
      src.onended = () => { try { src.disconnect(); g.disconnect(); } catch (e) { /* 已断开 */ } };
      src.start(0);
      return;
    } catch (e) { /* 下面换备用 */ }
  }
  playNative(name, vol, rate);
}

export function muteSound(v) {
  muted = !!v;
  if (master) master.gain.value = muted ? 0 : MASTER;
  if (!muted && unlocked) unlockSound();
}
// 切到后台
export function pauseSound(v) {
  paused = !!v;
  if (master) master.gain.value = paused || muted ? 0 : MASTER;
  if (paused && pool) pool.forEach(x => { try { x.a.stop(); } catch (e) { /* 没在放 */ } });
  if (!paused) resume();
}
export const soundState = () => ({ state: ctx && ctx.state, raw: raw.size, decoded: buffers.size, blocked, muted, paused, played: played.slice() });
