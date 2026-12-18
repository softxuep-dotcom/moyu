export const portal = import.meta.env.VITE_PORTAL || 'web';
export const VERSION = import.meta.env.VITE_VERSION || '';   // 打包时写进来（package.json 的 pokiVersion）
export const SAVE_KEY = 'daixinmoyu_proto_v1';
let cachedSave = null;
let xhsWritable = false;
let pendingWrite = Promise.resolve();
let playing = false;
let sdk = null, isLoaded = false;
let waiting = [];   // SDK 还没好时先攒着的埋点

// 各平台不一样的功能都在这里开关
export const FEATURES = portal === 'poki'
  ? { salary: false, copy: false, rewardedRevive: true, inGameConfirm: true, sidePanels: true, instantStart: true }
  : { salary: true, copy: true, rewardedRevive: false, inGameConfirm: false, sidePanels: false, instantStart: false };
// instantStart：没有封面，新玩家加载完直接进第一天，老玩家直接进日历
// Poki 正式包里不留调试入口
export const DEBUG = !(portal === 'poki' && import.meta.env.PROD);

export async function initPlatform() {
  if (portal === 'poki') {
    // 方向键、空格、滚轮不能带着外面的网页一起滚
    window.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); });
    window.addEventListener('wheel', e => e.preventDefault(), { passive: false });
    (async () => {                              // 不等它：SDK 再慢也不耽误加载
      await window.PokiSDK.init();
      sdk = window.PokiSDK;
      sdk.movePill?.(15, 0);                    // 手机上 Poki 的小按钮往下挪，别挡住顶栏
      const queued = waiting; waiting = null;
      queued.forEach(e => measure(...e));
      if (isLoaded) sdk.gameLoadingFinished();  // SDK 比游戏还慢的时候补报
      if (playing) sdk.gameplayStart();
    })().catch(() => { /* 广告拦截等：没有 SDK 也照常玩 */ });
  }
  if (portal === 'xiaohongshu') {
    const host = window.xhs?.miniTool;
    if (!host?.getStorage || !host.setStorage) return;
    try {
      const value = await Promise.race([host.getStorage({key: SAVE_KEY}), new Promise((_, reject) => setTimeout(reject, 3000))]);
      cachedSave = value?.data || null;
      xhsWritable = true;
    } catch { /* Keep session data when storage cannot be read. */ }
  }
}

export function readSave() {
  return portal === 'xiaohongshu' ? cachedSave : localStorage.getItem(SAVE_KEY);
}
export function persistSave(value) {
  if (portal !== 'xiaohongshu') { localStorage.setItem(SAVE_KEY, value); return; }
  cachedSave = value;
  if (xhsWritable) pendingWrite = pendingWrite.then(() => window.xhs.miniTool.setStorage({key: SAVE_KEY, data: value})).catch(() => {});
}
// ---------- Poki 上报 ----------
// 加载完成报一次
export function loaded() { isLoaded = true; sdk?.gameLoadingFinished(); }
// 真正在玩 = start，暂停、被叫走、结算、切后台、看广告 = stop。不会连报两次同一个
export function setPlaying(active) {
  if (active === playing) return;
  playing = active;
  if (active) sdk?.gameplayStart();
  else sdk?.gameplayStop();
}
// 埋点：分类、对象、动作。SDK 没好先攒着，没有 SDK 就丢掉，绝不影响游戏
export function measure(category, what, action) {
  if (portal !== 'poki') return;
  if (!sdk) { if (waiting && waiting.length < 60) waiting.push([category, what, action]); return; }
  try { sdk.measure?.(category, String(what), action); } catch (e) { /* 埋点出错不管 */ }
}
// 插屏：每次要开始玩之前都叫一下，放不放由 Poki 决定（官方要求不要自己加计时或次数）
export async function commercialBreak(mute) {
  if (!sdk) return;
  try { await sdk.commercialBreak(() => mute(true)); }
  catch { /* 放不出来就直接继续 */ }
  finally { mute(false); }
}
// SDK 初始化完成才展示广告入口。是否有广告可播，仍以本次请求为准。
export function rewardedAvailable() {
  return FEATURES.rewardedRevive && typeof sdk?.rewardedBreak === 'function';
}

export async function rewardedBreak(mute) {
  if (!rewardedAvailable()) return 'unavailable';
  let started = false;
  try {
    const completed = await sdk.rewardedBreak(() => {
      started = true;
      mute(true);
    });
    if (completed === true) return 'watched';
    return started ? 'incomplete' : 'unavailable';
  }
  catch { return 'unavailable'; }
  finally { mute(false); }
}
