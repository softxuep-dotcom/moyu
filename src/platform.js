export const portal = import.meta.env.VITE_PORTAL || 'web';
export const SAVE_KEY = 'daixinmoyu_proto_v1';
let cachedSave = null;
let xhsWritable = false;
let pendingWrite = Promise.resolve();
let playing = false;
let sdk;

export async function initPlatform() {
  if (portal === 'poki') {
    try {
      await window.PokiSDK.init();
      sdk = window.PokiSDK;
    } catch { /* Allow offline previews. */ }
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
export function loaded() { sdk?.gameLoadingFinished(); }
export function setPlaying(active) {
  if (active === playing) return;
  playing = active;
  if (active) sdk?.gameplayStart();
  else sdk?.gameplayStop();
}
export async function commercialBreak(mute) {
  if (!sdk) return;
  try { await sdk.commercialBreak(() => mute(true)); }
  catch { /* Continue after a blocked ad. */ }
  finally { mute(false); }
}
export function switchLanguage() {
  const next = document.documentElement.lang === 'en' ? 'zh' : 'en';
  try { localStorage.setItem('moyu_language', next); } catch {}
  const url = new URL(location.href);
  url.searchParams.set('lang', next);
  location.replace(url.href);
}
