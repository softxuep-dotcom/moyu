// 电脑端小游戏键盘（微信 / 抖音 PC 版）：把宿主的 onKeyDown / onKeyUp 转成标准 keydown / keyup 事件，
// 派发到适配器的私有 window。Phaser 键盘插件（WASD / 方向键移动）、选卡数字键、Esc / 空格暂停都沿用网页同一套代码。
// 手机端没有这两个接口，自动跳过。切后台 / 失焦时松开所有按键，避免角色一直朝一个方向走。
const NAMED_KEY_CODES = Object.freeze({
  Space: 32, Enter: 13, NumpadEnter: 13, Escape: 27, Tab: 9, Backspace: 8,
  ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40,
  ShiftLeft: 16, ShiftRight: 16, ControlLeft: 17, ControlRight: 17, AltLeft: 18, AltRight: 18,
});
// 部分宿主只给 key（或老式 key 名），先换成标准 code。
const KEY_TO_CODE = Object.freeze({
  ' ': 'Space', Spacebar: 'Space', Esc: 'Escape', Enter: 'Enter', Escape: 'Escape', Tab: 'Tab',
  Up: 'ArrowUp', Down: 'ArrowDown', Left: 'ArrowLeft', Right: 'ArrowRight',
  ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
});

// 返回 { code, key, keyCode }；无法识别的键 keyCode 为 0。
export function normalizeHostKey(res = {}) {
  let code = typeof res.code === 'string' && res.code ? res.code : '';
  const key = typeof res.key === 'string' ? res.key : '';
  if (!code) {
    if (KEY_TO_CODE[key]) code = KEY_TO_CODE[key];
    else if (/^[a-z]$/i.test(key)) code = `Key${key.toUpperCase()}`;
    else if (/^[0-9]$/.test(key)) code = `Digit${key}`;
  }
  let keyCode = 0;
  let m;
  if ((m = /^Key([A-Z])$/.exec(code))) keyCode = m[1].charCodeAt(0);
  else if ((m = /^Digit([0-9])$/.exec(code))) keyCode = 48 + Number(m[1]);
  else if ((m = /^Numpad([0-9])$/.exec(code))) keyCode = 96 + Number(m[1]);
  else if (NAMED_KEY_CODES[code]) keyCode = NAMED_KEY_CODES[code];
  else if (Number.isFinite(res.keyCode)) keyCode = res.keyCode;
  return { code, key: key || code, keyCode };
}

export function installKeyboardBridge(api, win, HostEvent) {
  if (typeof api?.onKeyDown !== 'function') return null;
  const held = new Set();
  const send = (type, res) => {
    const k = normalizeHostKey(res);
    if (!k.keyCode) return;
    const repeat = type === 'keydown' && held.has(k.code);
    if (type === 'keydown') held.add(k.code);
    else held.delete(k.code);
    win.dispatchEvent(new HostEvent(type, {
      code: k.code, key: k.key, keyCode: k.keyCode, which: k.keyCode, repeat, location: 0,
      altKey: false, ctrlKey: false, shiftKey: false, metaKey: false,
      timeStamp: res?.timeStamp || Date.now(),
    }));
  };
  api.onKeyDown(res => send('keydown', res));
  api.onKeyUp?.(res => send('keyup', res));
  return {
    get held() { return held.size; },
    releaseAll() { for (const code of [...held]) send('keyup', { code }); },
  };
}

// 电脑端判定：微信 / 抖音 PC 版 platform 为 windows / mac（部分版本 deviceType 为 pc）。
export function isDesktopHost(info = {}) {
  return /^(windows|mac|macos|pc)$/i.test(String(info.platform || '')) || String(info.deviceType || '').toLowerCase() === 'pc';
}
