export const portal = import.meta.env.VITE_PORTAL || 'web';
export const SAVE_KEY = 'daixinmoyu_proto_v1';
let cachedSave = null;
let xhsWritable = false;
let pendingWrite = Promise.resolve();
let playing = false;
let sdk = null, isLoaded = false;

// 各平台不一样的功能都在这里开关
export const FEATURES = portal === 'poki'
  ? { salary: false, copy: false, rewardedRevive: true, inGameConfirm: true, sidePanels: true }
  : { salary: true, copy: true, rewardedRevive: false, inGameConfirm: false, sidePanels: false };
// Poki 正式包里不留调试入口
export const DEBUG = !(portal === 'poki' && import.meta.env.PROD);

export async function initPlatform() {
  if (portal === 'poki') {
    // 方向键、空格、滚轮不能带着外面的网页一起滚
    window.addEventListener('keydown', e => { if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault(); });
    window.addEventListener('wheel', e => e.preventDefault(), { passive: false });
    const init = (async () => {
      await window.PokiSDK.init();
      sdk = window.PokiSDK;
      sdk.movePill?.(15, 0);                    // 手机上 Poki 的小按钮往下挪，别挡住顶栏
      if (isLoaded) sdk.gameLoadingFinished();  // SDK 比游戏还慢的时候补报
      if (playing) sdk.gameplayStart();
    })().catch(() => { /* 广告拦截等：没有 SDK 也照常玩 */ });
    await Promise.race([init, new Promise(ok => setTimeout(ok, 4000))]);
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
// 插屏：每次要开始玩之前都叫一下，放不放由 Poki 决定（官方要求不要自己加计时或次数）
export async function commercialBreak(mute) {
  if (!sdk) return;
  try { await sdk.commercialBreak(() => mute(true)); }
  catch { /* 放不出来就直接继续 */ }
  finally { mute(false); }
}
// 激励视频：看完返回 true
export async function rewardedBreak(mute) {
  if (!sdk) return false;
  try { return (await sdk.rewardedBreak(() => mute(true))) === true; }
  catch { return false; }
  finally { mute(false); }
}
