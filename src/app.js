// 熬到六点 —— 流程、输入、存档（Phaser 版；原 js/main.js 的逻辑原样搬过来）
// 老板键已移除：手机上切到别的应用游戏就会自动暂停，效果一样，而且双指老板键容易误触。
import { CONFIG as C, LEVELS, DAYS_PER_PAGE, KEYS } from './logic/config.js';
import { Game as G } from './logic/game.js';
import { itemById, purchase } from './logic/decor.js';
import * as R from './ui/render.js';
import { screenDims } from './engine/layout.js';
import { getRenderScale } from './engine/displayResolution.js';
import { addRecord } from './logic/records.js';
import { t, lang, nextLang, setLang } from './text/index.js';
import { track } from './analytics.js';

// ---------- 存档（只存本机） ----------
import { portal, DEBUG, readSave, persistSave, setPlaying, commercialBreak, rewardedBreak, FEATURES } from './platform.js';
import { initSound, unlockSound, playSound, muteSound, pauseSound, soundState } from './sound.js';
function defaultSave() {
  return { owned: {}, equip: {}, shopSeen: {}, clipsSeen: {}, wish: null, unlocked: 1, stars: {}, cleared: {}, tutSeen: {}, started: {}, tries: {}, met: {}, records: {}, coins: 0, salary: 0, sound: true };
}
function loadSave() {
  try {
    const raw = readSave();
    if (raw) {
      const s = Object.assign(defaultSave(), JSON.parse(raw));
      // 以前打通周六的存档：直接解锁后面新增的日子
      const top = Math.max(0, ...Object.keys(s.cleared).filter(k => s.cleared[k]).map(Number));
      s.unlocked = Math.min(LEVELS.length, Math.max(s.unlocked, top + 1));
      // 1.1 换了第二到四天的出场顺序：这几天的课按新内容重上一次
      if (!s.order2) { [2, 3, 4].forEach(d => delete s.tutSeen[d]); s.order2 = 1; }
      // 1.1 第三天保洁的课改成无字的新课：重上一次
      if (!s.order3) { delete s.tutSeen[3]; s.order3 = 1; }
      // 1.1 起记每天第一次开始（埋点按存档算人数用）：已经解锁到后面的天，前面的肯定开始过
      if (!s.order4) { for (let d = 1; d < s.unlocked; d++) s.started[d] = true; s.order4 = 1; }
      // 2026-12-07 第二天换回保洁、HR 挪到第三天：这两天的课按新内容重上一次
      if (!s.order5) { delete s.tutSeen[2]; delete s.tutSeen[3]; s.order5 = 1; }
      // 2026-12-07 第 2–5 天不再上课：meet 埋点只算新玩家，上过那一天的课或过了那一天的老玩家不算"第一次见面"
      if (!s.order6) { for (const [who, day] of Object.entries(MEET_DAY)) if (s.tutSeen[day] || s.cleared[day]) s.met[who] = MEET_MAX; s.order6 = 1; }
      return s;
    }
  } catch (e) { /* 隐私模式等情况读不到，直接用默认 */ }
  return defaultSave();
}

// 每个人第一次出场在第几天；meet 埋点报每份存档前几次见面
const MEET_DAY = { cleaner: 2, hr: 3, juan: 4, dark: 5 }, MEET_MAX = 5;
const GAME_DAY_INDEX = LEVELS.findIndex(lv => lv.activities.includes('game'));

function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }

export function createApp(scene, P) {
  let save = loadSave();
  const writeSave = () => { try { persistSave(JSON.stringify(save)); } catch (e) { /* 写不进去就算了 */ } };

  const mute = ad => { if (scene.sound) scene.sound.mute = ad || !save.sound; muteSound(ad || !save.sound); };
  mute(false);
  initSound();
  let adPending = false;
  const app = {
    screen: FEATURES.instantStart ? 'menu' : 'cover', // cover（Poki 没有） | menu | intro | play | result | settings | rank
    rankDay: 0, lastRecord: null, // 战绩榜当前看哪一天；刚上榜的那一局
    caughtT: 9, levelIndex: 0, page: 0, activity: null, game: null, seed: null,
    overlay: null,         // null | pause | hidden | countdown | unlockAll | activity
    countdown: 0,
    buttons: [], pressedId: null,
    ui: { dragOverToggle: false },
    result: null, flash: null, resetAsk: 0, time: 0, debug: false,
    kbd: false,            // 玩家最近一次用的是键盘：提示画键帽，否则画手势（和屏幕横竖无关）
    // 工作画面的表格贴图，按画面尺寸和清晰度生成一次
    sheetKey: view => R.sheetTexture(scene, view.w, view.h, Math.max(1, Math.min(3, getRenderScale()))),
  };
  const dims = () => screenDims(scene);
  const hitButton = p => {
    for (let i = app.buttons.length - 1; i >= 0; i--) if (inRect(p, app.buttons[i].rect)) return app.buttons[i].id;
    return null;
  };

  // ---------- 流程 ----------
  // 日历翻到：刚玩的那一天所在的周；刚打开游戏时是最新解锁的那一周
  function goMenu() {
    track.leave();
    app.page = Math.floor((app.game || app.screen === 'intro' ? app.levelIndex : app.screen === 'settings' || app.screen === 'rank' ? app.page * DAYS_PER_PAGE : save.unlocked - 1) / DAYS_PER_PAGE);
    app.screen = 'menu'; app.game = null; app.overlay = null; }
  const curLevel = () => LEVELS[app.levelIndex];
  function goIntro(i) {
    app.levelIndex = i;
    const lv = curLevel();
    if (lv.activities.indexOf(app.activity) < 0) app.activity = lv.activities[0];
    app.screen = 'intro'; app.overlay = null;
  }
  // 开场说明页没人看（2026-12-04 用户定去掉）：点某一天、点"下一天"直接开玩，开局在画面上方亮出今天的主角，再缩进对应的"看"按钮。
  // 只有第一天老板有课，其余的人让玩家自己摸索（2026-12-07 用户定）；休息方式在日历页选，记在存档里
  function playDay(i) {
    app.levelIndex = i;
    const lv = curLevel();
    app.activity = lv.activities.indexOf(save.activity) >= 0 ? save.activity : lv.activities[0];
    startPlay();
    app.opening = 0;
  }
  function needsChoice() {
    const day = LEVELS[GAME_DAY_INDEX].day;
    return !save.choseActivity && !save.started[day] && !save.cleared[day];
  }
  function showChoice() {
    app.overlay = 'activity';
    app.choiceAt = app.time;
    playSound('star');
  }
  function startPlay(replayTutorial = false) {
    const lv = curLevel();
    app.game = G.create(app.levelIndex, { activity: app.activity, tutorial: replayTutorial || !save.tutSeen[lv.day], seed: app.seed });
    app.game.equip = {...save.equip,day:lv.day};
    app.game.petOffset = lv.day > 10 ? (lv.day-10)*2 : 0;
    if ([7,10].includes(lv.day) && !save.started[lv.day]) track.event('news','day-' + lv.day,'reached');
    const tryNo = (save.tries[lv.day] || 0) + 1;
    track.begin(app.game, !save.started[lv.day], () => { save.started[lv.day] = true; writeSave(); }, tryNo, () => { save.tries[lv.day] = tryNo; writeSave(); });
    app.screen = 'play'; app.overlay = null; app.ui.dragOverToggle = false; app.cheer = null; app.opening = null;
  }
  function goResult() {
    const g = app.game, lv = g.lv;
    const stars = G.stars(g), win = g.result === 'win';
    let coins = 0, rank = 0;
    const firstClear = win && !save.cleared[lv.day];
    if (win) {
      coins = !firstClear ? 5 + 10 * Math.max(0, stars - (save.stars[lv.day] || 0)) : C.COIN_CLEAR + Math.floor(g.moyu - lv.target) + (stars === 3 ? C.COIN_3STAR : 0);
      save.coins += coins;
      save.cleared[lv.day] = true;
      save.stars[lv.day] = Math.max(save.stars[lv.day] || 0, stars);
      save.unlocked = Math.max(save.unlocked, Math.min(LEVELS.length, app.levelIndex + 2));
      rank = addRecord(save, lv.day, { score: g.moyu, stars, act: g.act.id, time: Date.now() });
      app.rankDay = app.levelIndex;
    }
    app.lastRecord = rank ? { day: lv.day, rank } : null;
    writeSave();
    app.result = {
      at: app.time, result: g.result, stars, moyu: g.moyu, target: lv.target, levelName: lv.name,
      minutes: Math.round(g.moyuSeconds * C.GAME_MINUTES / G.daySeconds(g)),
      closeCalls: g.stats.closeCalls, falseAlarms: g.stats.falseAlarms, revived: g.reviveUsed,
      coins, rank, hasNext: win && app.levelIndex + 1 < LEVELS.length, allClear: win && app.levelIndex + 1 === LEVELS.length, income: 0,
      stats: g.stats,
      showChoice: firstClear && app.levelIndex + 1 === GAME_DAY_INDEX && needsChoice(),
    };
    updateIncome();
    app.preview = null;
    app.screen = 'result';
    track.result(win, stars, firstClear);
    track.shown(win ? 'win' : 'short');
    track.see('result', [app.result.hasNext ? ['button', 'result-next'] : ['button', 'result-again']]);
    playSound(win ? 'win' : 'lazy');
  }
  function updateIncome() {
    if (app.result) app.result.income = app.result.minutes * (save.salary / 21.75 / 8 / 60);
  }
  function pauseGame() {
    if (app.game) { G.endPeek(app.game); G.phoneInput(app.game, 'holdEnd'); }
    app.ui.dragOverToggle = false;
    app.overlay = 'pause';
  }
  function startCountdown(n) { app.overlay = 'countdown'; app.countdown = n || C.RESUME_COUNTDOWN; if (app.game) processEvents(app.game); playSound('count'); }
  function flash(text) { app.flash = { text, t: 2 }; }
  // 解锁全部关卡（买了，或者日历页左上角连点 12 下）
  function unlockAll() {
    const was = save.unlocked;
    save.unlocked = LEVELS.length; writeSave();
    app.overlay = null;
    flash(t(was >= LEVELS.length ? 'unlockAll.already' : 'unlockAll.done', { n: LEVELS.length }));
  }
  function secretTap() {
    const now = performance.now();
    app.secret = now - (app.secretAt || 0) < 1500 ? (app.secret || 0) + 1 : 1;
    app.secretAt = now;
    if (app.secret >= C.SECRET_TAPS) { app.secret = 0; track.event('unlock-all', 'secret', 'day-' + save.unlocked); unlockAll(); }
  }

  // ---------- 分享 / 月薪 ----------
  function shareText() {
    const r = app.result;
    let s = t('share.main', { day: r.levelName, n: r.minutes });
    if (FEATURES.salary && save.salary > 0) s += t('share.pay', { n: r.income.toFixed(1) });
    return s + t('share.close', { n: r.closeCalls });
  }
  function copyShare() {
    const s = shareText();
    if (portal === 'xiaohongshu') { flash(s); return; }
    try { navigator.clipboard.writeText(s).then(() => flash(t('share.copied')), () => flash(s)); } catch (e) { flash(s); }
  }
  const salaryEl = document.getElementById('salary');
  const salaryInput = document.getElementById('salaryInput');
  function setSalary(value) {
    const v = Number(value);
    if (!Number.isFinite(v) || v <= 0) return false;
    save.salary = v; writeSave(); updateIncome(); return true;
  }
  document.getElementById('salaryOk')?.addEventListener('click', () => {
    if (!setSalary(salaryInput.value)) { salaryInput.reportValidity(); return; }
    salaryEl.classList.remove('show');
  });
  document.getElementById('salaryCancel')?.addEventListener('click', () => salaryEl.classList.remove('show'));
  function askSalary() {
    if (portal === 'wechat') {
      globalThis.wx.showModal({ title: t('settings.salary'), editable: true, placeholderText: String(save.salary || 8000),
        success(result) { if (result.confirm) setSalary(result.content); } });
      return;
    }
    salaryInput.value = save.salary || '';
    salaryEl.classList.add('show');
    setTimeout(() => salaryInput.focus(), 50);
  }

  // 看广告期间：不上报、不接受输入、静音
  async function withAd(show) {
    adPending = true; setPlaying(false);
    try { return await show(); } finally { adPending = false; pointers.clear(); }
  }
  async function watchReward(id) {
    track.interact('rewarded', id);
    const outcome = await withAd(() => rewardedBreak(mute));
    track.event('reward-result', id, outcome);
    if (outcome === 'watched') return true;
    flash(t(outcome === 'incomplete' ? 'ending.noReward' : 'ending.adUnavailable'));
    app.flash.rewardFailure = true;
    return false;
  }
  async function onButton(id) {
    if (adPending) return;
    if (app.flash?.rewardFailure) app.flash = null;
    if (id === 'secret') { secretTap(); return; }   // 暗门：不出声、不埋点
    if (id !== 'sound') playSound('tap');
    // 先选玩法再进入周六。跳过弹窗时也可从结算页或日历重新选择。
    if (app.screen === 'result') app.result.showChoice = false;
    if (app.overlay === 'activity') {
      if (id === 'choice-close') { app.overlay = null; return; }
      if (id !== 'choice-video' && id !== 'choice-game') return;
      save.activity = id.slice('choice-'.length);
      save.choseActivity = true;
      writeSave();
      app.overlay = null;
      id = app.screen === 'result' ? 'next' : 'day:' + GAME_DAY_INDEX;
    } else if ((id === 'day:' + GAME_DAY_INDEX || (id === 'next' && app.levelIndex + 1 === GAME_DAY_INDEX)) && needsChoice()) {
      showChoice();
      return;
    }
    // 结算 / 被抓页上做了什么（after 埋点）
    if (app.screen === 'result' || (app.screen === 'play' && app.game && app.game.state === 'caught')) {
      const final = { next: 'next', retry: 'again', menu: 'menu' }[id];
      const other = { doubleCoins: 'double', shop: 'shop', unlockAsk: 'unlock-all' }[id] || (id.indexOf('buyNow:') === 0 ? 'buy' : null);
      if (final) track.chose(final, true); else if (other) track.chose(other, false);
    }
    if (id === 'next') track.interact('button', 'result-next');
    else if (id === 'retry') track.interact('button', app.screen === 'result' ? 'result-again' : 'caught-retry');
    else if (id === 'tutorial') track.event('tutorial', 'replay', 'selected');
    // 插屏：只在“马上要开始玩”的时候给机会（开始、重来、教学、继续），去说明页和日历不给
    if (id === 'start' || id === 'tutorial' || id === 'retry' || id === 'resume' || id === 'next' || id.indexOf('day:') === 0) await withAd(() => commercialBreak(mute));
    if (id.indexOf('day:') === 0) { playDay(+id.slice(4)); return; }
    if (id.indexOf('page:') === 0) { app.page += +id.slice(5); return; }
    if (id === 'unlockAsk') { app.overlay = 'unlockAll'; track.event('unlock-all', 'open', 'day-' + save.unlocked); return; }
    if (id === 'unlockClose') { app.overlay = null; return; }
    if (id === 'unlockNoop') return;
    if (id === 'unlockBuy') {
      const price = C.UNLOCK_ALL_PRICE;
      if (save.coins < price) { flash(t('unlockAll.short', { n: price - save.coins })); app.deny = { id, at: app.time }; return; }
      save.coins -= price; save.owned.unlockAll = true;
      track.event('unlock-all', 'buy', 'day-' + save.unlocked);
      unlockAll(); return;
    }
    if (id.indexOf('rank:') === 0) { app.rankDay = +id.slice(5); return; }
    if (id.indexOf('act:') === 0) { app.activity = save.activity = id.slice(4); save.choseActivity = true; writeSave(); return; }
    if (id === 'shop') {
      app.shopFrom = app.screen; app.shopTab = 0; app.shopSlot = null; app.preview = null;
      track.event('shop','open',app.screen === 'menu' ? 'calendar' : app.screen);
      app.screen = 'shop'; return;
    }
    if (id === 'shop-back') { app.screen = app.shopFrom; app.preview = null; return; }
    if (id.startsWith('slot:')) { app.shopSlot = id.slice(5); app.preview = null; return; }
    if (id.startsWith('tab:')) { app.shopTab = Number(id.slice(4)); app.shopSlot = null; app.preview = null; return; }
    if (id.startsWith('preview:')) {
      app.preview = id.slice(8);
      save.shopSeen[app.preview] = true; writeSave(); return;
    }
    if (id === 'buy' || id.startsWith('buyNow:')) {   // buyNow：结算页上直接买
      if (id.startsWith('buyNow:')) app.preview = id.slice(7);
      const i = itemById[app.preview];
      if (!i || i.day > save.unlocked) return;
      if (!save.owned[i.id] && save.coins < i.price) { save.wish = i.id; writeSave(); app.deny = { id, at: app.time }; return; }   // 钱不够：按钮抖一下
      const first = !Object.keys(save.owned).length, fresh = !save.owned[i.id];
      if (purchase(save, i.id)) {
        if (fresh) track.event('shop-buy',i.id,'day-' + save.unlocked);
        if (first) track.event('shop','first-buy','day-' + save.unlocked);
        writeSave(); app.preview = null;
      }
      return;
    }
    switch (id) {
      case 'cover': goMenu(); break;
      case 'start': startPlay(); break;
      case 'tutorial': startPlay(true); break;
      case 'menu': case 'quit': goMenu(); break;
      case 'pause': if (app.screen === 'play' && !app.overlay && app.game.state === 'play') pauseGame(); break;
      case 'resume': startCountdown(); break;
      case 'doubleCoins': {
        const result = app.result;
        if (!FEATURES.rewardedRevive || app.screen !== 'result' || !result || result.coins <= 0 || result.coinsDoubled) break;
        if (!(await watchReward(id))) break;
        if (app.result !== result || app.screen !== 'result' || result.coinsDoubled) break;
        save.coins += result.coins;
        result.coinFrom = result.coins; result.coinAt = app.time;   // 结算页从原来的数接着往上数
        result.coins *= 2;
        result.coinsDoubled = true;
        track.event('coins','double','watched');
        writeSave();
        track.event('reward-result', id, 'granted');
        break;
      }
      case 'revive': {
        const g = app.game;
        if (app.screen !== 'play' || g?.state !== 'caught' || g.reviveUsed) break;
        if (FEATURES.rewardedRevive && !(await watchReward(id))) break;
        if (app.game !== g || app.screen !== 'play' || !G.revive(g)) break;
        track.chose('revive', true);
        if (FEATURES.rewardedRevive) track.event('reward-result', id, 'granted');
        startCountdown(2);
        break;
      }
      case 'retry': startPlay(); break;
      case 'next': playDay(app.levelIndex + 1); break;
      case 'settings': app.screen = 'settings'; break;
      case 'rank': if (C.SHOW_RANK) app.screen = 'rank'; break;
      case 'language': track.event('language', nextLang(), 'selected'); setLang(nextLang()); break;
      case 'sound': save.sound = !save.sound; mute(false); playSound('tap'); writeSave(); break;
      case 'salary': askSalary(); break;
      case 'copy': copyShare(); break;
      case 'reset':
        const reset = () => { save = defaultSave(); app.rankDay = 0; app.lastRecord = null; mute(false); writeSave(); };
        if (portal === 'wechat') globalThis.wx.showModal({ title: t('settings.resetAsk'), success: r => { if (r.confirm) reset(); } });
        else if (FEATURES.inGameConfirm) { if (app.resetAsk > 0) { app.resetAsk = 0; reset(); } else app.resetAsk = 3; }
        else if (window.confirm(t('settings.resetAsk'))) reset();
        break;
    }
  }

  // ---------- 触摸 / 鼠标（Phaser 指针，坐标已是逻辑坐标） ----------
  const pointers = new Map();
  function playLayout() { return R.layoutFor(dims(), app.game.lv); }
  // 游戏画面里按钮的坐标是"内容列"坐标（x 相对 750 宽的内容列）
  function toContent(p) { return { x: p.x - dims().ox, y: p.y }; }

  function pointerDown(pt) {
    if (adPending) return;
    unlockSound();
    app.kbd = false;
    const ptr = { x: pt.x, y: pt.y, sx: pt.x, sy: pt.y, st: performance.now(), role: null, btn: null };
    pointers.set(pt.id, ptr);
    if (app.overlay === 'countdown') return;
    const g = app.game;
    if (app.screen === 'play' && !app.overlay && g && g.state === 'play') {
      const L = playLayout(), c = toContent(ptr);
      if (inRect(c, L.pause)) { ptr.role = 'pause'; app.pressedId = 'pause'; return; }
      for (const dir of Object.keys(L.peeks)) {
        if (inRect(c, L.peeks[dir])) { G.startPeek(g, dir); ptr.role = 'peek:' + dir; return; }
      }
      if (inRect(c, L.toggle)) { G.toggleHands(g); ptr.role = 'toggle'; return; }
      if (inRect(c, L.view)) {
        ptr.role = 'phone';
        G.phoneInput(g, g.act.input === 'hold' ? 'holdStart' : 'tap'); // 按下就算一次，点和上滑一样
      }
      return;
    }
    const id = hitButton(ptr);
    if (id) { ptr.role = 'button'; ptr.btn = id; app.pressedId = id; }
  }

  function pointerMove(pt) {
    const ptr = pointers.get(pt.id);
    if (!ptr) return;
    ptr.x = pt.x; ptr.y = pt.y;
    if (ptr.role && ptr.role.indexOf('peek:') === 0 && app.game) {
      app.ui.dragOverToggle = inRect(toContent(ptr), playLayout().toggle);
    }
  }

  function pointerUp(pt, cancelled) {
    const ptr = pointers.get(pt.id);
    pointers.delete(pt.id);
    if (!ptr) return;
    const g = app.game;
    app.pressedId = null;
    if (!ptr.role) return;
    if (ptr.role === 'phone') {   // 打小游戏：最后一根手指离开手机才算松手
      if (g && g.act.input === 'hold' && ![...pointers.values()].some(p => p.role === 'phone')) G.phoneInput(g, 'holdEnd');
      return;
    }
    if (ptr.role.indexOf('peek:') === 0) {
      if (g) {
        G.endPeek(g, ptr.role.slice(5));
        // 按住"看"的同时滑到大按钮上松手 = 切换
        if (!cancelled && app.screen === 'play' && inRect(toContent(ptr), playLayout().toggle)) G.toggleHands(g);
      }
      app.ui.dragOverToggle = false;
      return;
    }
    if (cancelled) return;
    if (ptr.role === 'pause') {
      if (g && inRect(toContent(ptr), playLayout().pause)) onButton('pause');
      return;
    }
    if (ptr.role === 'button') {
      const id = hitButton(ptr);
      if (id === ptr.btn) onButton(id);
    }
  }

  // ---------- 键盘（Poki 电脑、微信 PC 版）：键位见 config.js KEYS ----------
  const KEY_OF = {};
  for (const [act, codes] of Object.entries(KEYS)) for (const c of codes) KEY_OF[c] = act;
  const PEEKS = { front: 1, side: 1, back: 1 };
  window.addEventListener('keydown', e => {
    if (salaryEl?.classList.contains('show')) return;
    const g = app.game, act = KEY_OF[e.code];
    if (act && act !== 'pause') e.preventDefault();
    if (e.repeat || adPending || !act) return;
    unlockSound();
    if (act !== 'pause') app.kbd = true;
    if (act === 'pause' && app.overlay === 'pause') { onButton('resume'); return; }
    if (app.screen !== 'play' || app.overlay || !g) return;
    if (act === 'pause') { onButton('pause'); return; }
    if (g.state !== 'play') return;
    if (PEEKS[act]) G.startPeek(g, act);
    else if (act === 'toggle') G.toggleHands(g);
    else if (act === 'phone') G.phoneInput(g, g.act.input === 'hold' ? 'holdStart' : 'tap');
  });
  window.addEventListener('keyup', e => {
    const g = app.game, act = KEY_OF[e.code];
    if (!g || !act) return;
    if (PEEKS[act]) G.endPeek(g, act);
    if (act === 'phone' && g.act.input === 'hold') G.phoneInput(g, 'holdEnd');
  });

  // ---------- 切到后台自动暂停，回来倒计时 ----------
  function onHidden() {
    setPlaying(false);
    pauseSound(true);
    if (app.screen === 'play' && app.game && app.game.state === 'play' && !app.overlay) {
      G.endPeek(app.game);
      G.phoneInput(app.game, 'holdEnd');
      app.ui.dragOverToggle = false;
      app.overlay = 'hidden';
    }
  }
  function onVisible() { pauseSound(false); if (app.overlay === 'hidden') startCountdown(); }

  // ---------- 主循环 ----------
  // 走近没有任何声音，只能看影子和反光。人已经走到桌前、你在工作（安全了）才响脚步，只添一点紧张感
  function processEvents(g) {
    for (const ev of g.events) {
      if (ev.type === 'tea-start') track.event('event','tea','seen');
      else if (ev.type === 'tea-end') track.event('tea','end',ev.action);
      else if (ev.type === 'arrive') playSound(ev.who === 'hr' ? 'heels' : 'near');
      else if (ev.type === 'work' || ev.type === 'rest' || ev.type === 'peek') playSound('tap');   // 切换、看一眼：普通按钮声
      else if (ev.type === 'caught') { app.caughtT = 0; track.caught(ev.by); playSound('caught'); }
      else if (ev.type === 'star') {
        track.star(ev.n);
        // 同一帧的加分也能点亮星星，保留刚触发的躲避表情。
        if (!app.cheer?.icon) app.cheer = { t: 0, stars: ev.n, text: t('toast.star.' + ev.n) };
        playSound('star', { rate: [1, 1, 1.122, 1.26][ev.n] });
      }
      else if (ev.type === 'trip') {   // 和保洁 / HR / 同事 / 停电的前几次见面：自己摸出来没有
        const n = (save.met[ev.who] || 0) + 1;
        if (n <= MEET_MAX) { save.met[ev.who] = n; writeSave(); track.meet(ev.who, n, ev.action); }
      }
      else if (ev.type === 'clutch-saved') {
        track.clutch(ev.who, 'saved');
        app.cheer = { t: 0, stars: 0, icon: 'relief', text: t('toast.clutch', { n: C.CLUTCH_BONUS }) };
        playSound('star', { rate: 1.26 });
      }
      else if (ev.type === 'cleaner-bonus') {
        app.cheer = { t: 0, stars: 0, icon: 'note', text: t('toast.cleaner', { n: ev.n }) };
        playSound('star');
      }
      else if (ev.type === 'clutch-missed') track.clutch(ev.who, 'missed');
      else if (ev.type === 'rush') { app.cheer = { t: 0, stars: 0, text: t('toast.rush') }; playSound('star'); }
      else if (ev.type === 'dodged') { app.cheer = { t: 0, stars: 0, text: t('toast.dodged') }; playSound('star'); }
      else playSound(ev.type);
    }
    g.events.length = 0;
  }
  function tick(dt) {
    const playing = !document.hidden && app.screen === 'play' && app.game?.state === 'play' && !app.overlay && !adPending
      && app.game.tut?.step !== 'start';   // 第一天要等玩家动手才算开始玩
    setPlaying(playing);
    app.time += dt;
    if (app.resetAsk > 0) app.resetAsk -= dt;
    if (app.cheer && !app.overlay) { app.cheer.t += dt; if (app.cheer.t > 1.7) app.cheer = null; }
    if (app.flash) { app.flash.t -= dt; if (app.flash.t <= 0) app.flash = null; }
    if (app.screen === 'result' && app.result.showChoice && !app.overlay && !app.pressedId
        && !adPending && app.time - app.result.at >= 1.9) {
      app.result.showChoice = false;
      showChoice();
    }
    if (app.screen !== 'play' || !app.game) return;
    const g = app.game;
    track.frame(playing, g.tutEnabled && !save.tutSeen[g.lv.day]);
    if (g.state === 'caught' && !app.overlay) {
      app.caughtT += dt;
      if (app.caughtT >= 1.1) track.shown('caught');
      if (app.caughtT >= 1.1) track.see('caught' + g.reviveUsed, [['button', 'caught-retry']]);
    }
    if (app.overlay === 'countdown') {
      const before = Math.ceil(app.countdown);
      app.countdown -= dt;
      if (app.countdown > 0 && Math.ceil(app.countdown) < before) playSound('count');
      if (app.countdown <= 0) app.overlay = null;
      return;
    }
    if (app.overlay) return;
    if (app.opening != null && (app.opening += dt) > C.OPENING) app.opening = null;
    G.update(g, dt);
    if (!save.sawReflection && g.state === 'play' && !g.peek && !g.slow && g.hands === 'phone'
        && g.hr?.phase === 'out' && G.reflectLevel(g) > 0) {
      g.reflectionHintAt = g.clock;
      save.sawReflection = true;
      writeSave();
    }
    if (g.lv.day >= 10 && g.act.input === 'tap' && g.hands === 'phone' && !g.peek) {
      const clip = (g.contentIndex + g.petOffset) % 9;
      if (clip < 3 && !save.clipsSeen[clip]) {
        g.newClipAt = g.contentIndex;
        save.clipsSeen[clip] = true;
        if (!save.petSeen) track.event('video','pack-A','first-seen');
        save.petSeen = true; writeSave();
      }
    }
    processEvents(g);
    if (g.tutEnabled && !g.tut && !save.tutSeen[g.lv.day]) track.frame(playing, true);   // 最后一步走完
    if (g.tutEnabled && !g.tut && !save.tutSeen[g.lv.day]) { save.tutSeen[g.lv.day] = true; writeSave(); }
    if (g.state === 'done') goResult();
  }

  function drawFlash(d) {
    const f = app.flash;
    P.setAlpha(Math.min(1, f.t * 3));
    const w = Math.min(700, P.measure(f.text, 28, true) + 48);
    P.box(d.W / 2 - w / 2, d.safeTop + 60, w, 60, 12, 'rgba(40,40,46,0.92)');
    P.text(f.text, d.W / 2, d.safeTop + 90, 28, '#FFFFFF', 'center', true);
    P.setAlpha(1);
  }

  function draw() {
    const d = dims();
    P.begin();
    app.buttons = [];
    switch (app.screen) {
      case 'cover': R.drawCover(P, app, d, app.time); break;
      case 'settings': R.drawSettings(P, app, save, d); break;
      case 'rank': R.drawRank(P, app, save, d); break;
      case 'menu': R.drawMenu(P, app, save, d); if (app.overlay === 'unlockAll') R.drawUnlockAll(P, app, save, d); break;
      case 'intro': R.drawIntro(P, app, curLevel(), app.activity, d, app.levelIndex === 0 && save.tutSeen[1]); break;
      case 'play':
      {
        // 被抓的一瞬间画面左右一震（只是画面，不震手机）
        const sh = app.game.state === 'caught' ? R.shake(app.caughtT, 14, 0.4, 50) : 0, dv = sh ? { ...d, ox: d.ox + sh } : d;
        R.drawPlay(P, app, app.game, dv, app.time);
        // 先定格一拍：看清是哪一刻、手机还在手上，再出结算
        if (app.game.state === 'caught') { if (app.caughtT < 1.1) R.drawCaughtFreeze(P, app, app.game, dv); else R.drawCaught(P, app, app.game, d); }
        if (app.overlay === 'pause' || app.overlay === 'hidden') R.drawPause(P, app, d);
        if (app.overlay === 'countdown') R.drawCountdown(P, Math.ceil(app.countdown), d);
        if (app.opening != null && app.game.state === 'play') R.drawOpening(P, app.game, d, app.opening);
        break;
      }
      case 'shop': R.drawShop(P, app, save, d); break;
      case 'result': R.drawResult(P, app, app.result, save, d, app.time); if (app.overlay === 'unlockAll') R.drawUnlockAll(P, app, save, d); break;
    }
    if (app.overlay === 'activity') R.drawActivityChoice(P, app, d, LEVELS[GAME_DAY_INDEX]);
    R.drawPressed(P, app);
    if (app.flash) drawFlash(d);
    if (FEATURES.rewardedRevive && !app.overlay) track.rewardVisible(app.buttons);
    P.end();
  }

  // ---------- 进游戏 ----------
  track.event('language', lang, 'loaded');
  if (FEATURES.instantStart) {
    if (save.unlocked === 1 && !save.tutSeen[1]) { goIntro(0); startPlay(); }
    else goMenu();
  }

  // ---------- 调试入口 ----------
  // 网页测试用（Poki 正式包没有）。可以连着写，比如 ?unlock&debug（# 开头也行）
  // #unlock 解锁全部天、#unlock=12 解锁到第 12 天（写进存档，进日历随便点）；#play=3 或 #day=3 直接开玩第 3 天；
  // #debug 显示内部状态和点击速度；#seed=123 固定随机
  if (DEBUG && typeof location !== 'undefined') {
    // ?unlock&debug 和 #unlock&debug 都认（问号是常见写法，井号改了不用重新加载页面）
    const params = new URLSearchParams([(location.search || '').slice(1), (location.hash || '').slice(1)].filter(Boolean).join('&'));
    if (params.has('debug')) app.debug = true;
    if (params.has('seed')) app.seed = +params.get('seed');
    if (params.has('unlock')) {
      const n = Math.max(1, Math.min(LEVELS.length, +params.get('unlock') || LEVELS.length));
      save.unlocked = Math.max(save.unlocked, n);
      writeSave();
      goMenu();
      app.page = 0;   // 从第一周开始翻
    }
    const jump = params.get('play') || params.get('day');
    if (jump) {
      const i = Math.max(1, Math.min(LEVELS.length, +jump || 1)) - 1;
      save.unlocked = Math.max(save.unlocked, i + 1);
      writeSave();
      playDay(i);
    }
  }

  if (DEBUG) window.__MY = {
    app, G, scene,
    get save() { return save; },
    tick, draw, onButton, sound: soundState,
    // 当前游戏画面的布局，以及逻辑坐标 → 网页坐标的换算（测试点击用）
    layout() { return app.game ? R.layoutFor(dims(), app.game.lv) : null; },
    toCss(x, y) {
      const r = scene.game.canvas.getBoundingClientRect(), d = dims();
      return [Math.round(r.left + (x + d.ox) * r.width / d.W), Math.round(r.top + y * r.height / d.H)];
    },
    // 手动推进（预览面板隐藏时 requestAnimationFrame 不跑，用这个测）
    step(dt, n) {
      for (let i = 0; i < (n || 1); i++) tick(dt);
      draw();
      const g = app.game;
      return g ? { screen: app.screen, t: +g.t.toFixed(2), moyu: +g.moyu.toFixed(1), state: g.state, hands: g.hands } : { screen: app.screen };
    },
    startDay(i, activity, opts) {
      opts = opts || {};
      if (opts.noTutorial) save.tutSeen[LEVELS[i].day] = true;
      goIntro(i);
      if (activity) app.activity = activity;
      startPlay();
      return app.game;
    },
  };

  return { app, tick, draw, pointerDown, pointerMove, pointerUp, onHidden, onVisible };
}
