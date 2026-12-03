// 熬到六点 —— 游戏规则和状态
// 只管规则，不碰绘图和输入：Phaser 版和以后的小游戏版共用这一份。
import { CONFIG as C, LEVELS, ACTIVITIES } from './config.js';
import { t } from '../text/index.js';


// ---------- 工具 ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randRange(g, r) { return r[0] + g.rand() * (r[1] - r[0]); }
function handsSafe(g) { return g.hands === 'keyboard' || g.hands === 'toKeyboard'; }
function toast(g, text, dur) { g.toasts.push({ text, t: dur || 1.8 }); }

// ---------- 创建 ----------
// 走动的角色（老板、保洁阿姨）
// node：0 在屋里 · 1 门口 · 2 走廊远处 · 3 走廊近处 · 4 你桌前（只有老板）
// phase：home 在屋里等 · out 往外走 · inspect 在桌前检查 · return 往回走
function makeWalker(kind, cfg) {
  return {
    kind, cfg, node: 0, phase: 'home', wait: cfg.firstDelay,
  };
}

function create(levelIndex, opts) {
  opts = opts || {};
  const lv = LEVELS[levelIndex];
  const actId = opts.activity && lv.activities.indexOf(opts.activity) >= 0 ? opts.activity : lv.activities[0];
  const seed = opts.seed != null ? opts.seed : (Date.now() ^ (levelIndex * 7919));
  const g = {
    levelIndex, lv, act: ACTIVITIES[actId], seed, rand: mulberry32(seed),
    t: 0,                 // 游戏时间（秒），冻结时不走
    state: 'play',        // play | caught | done
    result: null,         // win | lazy
    frozen: false,        // 教学暂停：世界不动，但玩家可以操作
    moyu: 0, moyuSeconds: 0,
    hands: 'phone',       // phone | toKeyboard | keyboard | toPhone
    handsT: 0, handsDur: 0,
    peek: null,           // null | front | side
    contentIndex: 0, page: 1,
    taps: [], shownAt: -99,   // 刷视频：最近 1 秒里按的时刻、上次换画面的时刻
    readT: 0,                 // 看小说：这一页看了多久
    holding: false,           // 打小游戏：是否按住了手机屏幕
    round: 0, rounds: 0,      // 打小游戏：这一局打了多久、打完几局
    pops: [], brokenT: 0,     // 画面反馈：冒心 / 冒分、这一局白打了
    walkers: [], boss: null, cleaner: null, juan: null, hr: null,
    dark: lv.dark ? { on: false, done: false, since: 0 } : null, // 停电：每天一次
    tut: null, tutEnabled: !!opts.tutorial, hint: null,
    events: [], toasts: [],
    falseAlarmT: 0,
    lastToKeyboardStart: -99,
    reviveUsed: false,
    cheered: 0,           // 已经报过几颗星
    caught: null,
    stats: { closeCalls: 0, falseAlarms: 0, inputs: 0, peeks: 0, glances: 0 },
  };
  g.boss = makeWalker('boss', lv.boss);
  g.walkers.push(g.boss);
  if (lv.cleaner) { g.cleaner = makeWalker('cleaner', lv.cleaner); g.walkers.push(g.cleaner); }
  // HR 和老板一样走 4 站：0 门外 · 1 后门口 · 2 过道中间 · 3 你身后不远 · 4 站在你身后检查
  if (lv.hr) { g.hr = makeWalker('hr', lv.hr); g.walkers.push(g.hr); }
  // 同事：seat 工作 → squint 斜眼 → stare 看着你。没有任何预兆，只有看旁边才看得到
  if (lv.juan) g.juan = { cfg: lv.juan, state: 'seat', t: lv.juan.firstDelay };
  if (g.tutEnabled) {
    const first = { 1: 'wait-boss', 2: 'wait-cleaner', 3: 'wait-juan', 4: 'wait-hr', 5: 'wait-dark' }[lv.day];
    if (first) g.tut = { day: lv.day, step: first };
  }
  return g;
}

// ---------- 角色移动 ----------
function stepTime(g, w, node) {
  let t = w.cfg.step + (g.rand() * 2 - 1) * C.STEP_JITTER;
  if (node === 3) {
    if (w.kind === 'boss') t = Math.max(t, w.cfg.nearMin); // 公平底线
    if (w.kind === 'hr') t = Math.max(t, w.cfg.nearMin);
    if (w.kind === 'cleaner') t = Math.max(t, w.cfg.mop);    // 阿姨在近处拖地
  }
  return Math.max(0.3, t);
}
function returnStep(w) { return w.cfg.step * C.RETURN_STEP_MULT; }
function inspects(w) { return w.kind === 'boss' || w.kind === 'hr'; }

function updateWalker(g, w, dt) {
  if (w.phase === 'inspect' && !(g.hands === 'keyboard')) { catchPlayer(g, w.kind); return; }
  w.wait -= dt;
  if (w.wait > 0) return;

  switch (w.phase) {
    case 'home':
      w.phase = 'out'; w.node = 1;
      w.wait = stepTime(g, w, 1);
      break;

    case 'out':
      // 假动作：走到一半直接回去
      if (w.kind === 'boss' && (w.node === 2 || w.node === 3) && g.rand() < (w.cfg.fake || 0)) {
        w.phase = 'return'; w.wait = returnStep(w);
        break;
      }
      if (w.node < 3) {
        w.node += 1;
        w.wait = stepTime(g, w, w.node);
      } else if (inspects(w)) {
        w.node = 4; w.phase = 'inspect';
        w.wait = C.INSPECT_TIME;
        arrives(g, w);
      } else {
        w.phase = 'return'; w.wait = returnStep(w);
      }
      break;

    case 'inspect':
      w.phase = 'return'; w.node = 3; w.wait = returnStep(w);
      toast(g, t(w.kind === 'hr' ? 'toast.hr.leave' : 'toast.boss.leave'));
      break;

    case 'return':
      w.node -= 1;
      if (w.node <= 0) {
        w.node = 0; w.phase = 'home';
        w.wait = randRange(g, w.cfg.interval);
      } else {
        w.wait = returnStep(w);
      }
      break;
  }
}

function arrives(g, w) {
  checkHands(g, w.kind);
  if (g.state === 'play') g.events.push({ type: 'arrive', who: w.kind }); // 已经安全，只是“他就站在旁边”
}

// 有人看过来的那一刻：没在工作就输，刚收好手机算险险过关
function checkHands(g, by) {
  if (g.hands !== 'keyboard') { catchPlayer(g, by); return; }
  const settledAt = g.lastToKeyboardStart + g.act.retract;
  if (g.t - settledAt < C.CLOSE_CALL_WINDOW) {
    g.stats.closeCalls++;
    g.events.push({ type: 'phew' });
    toast(g, t('toast.close'));
  }
}

function catchPlayer(g, by) {
  g.state = 'caught';
  g.caught = { by, snap: snapshot(g) };
  g.peek = null;
  g.events.push({ type: 'caught', by });
}

function snapshot(g) {
  return {
    lv: g.lv,
    boss: { node: g.boss.node, phase: g.boss.phase },
    cleaner: g.cleaner ? { node: g.cleaner.node, phase: g.cleaner.phase } : null,
    hr: g.hr ? { node: g.hr.node, phase: g.hr.phase } : null,
    juan: g.juan ? { state: g.juan.state } : null,
  };
}

// ---------- 同事随机看你 ----------
function updateJuan(g, dt) {
  const j = g.juan;
  if (!j) return;
  // 教学：等老板在屋里、你正在休息时才看第一眼，保证这一课上得成
  if (j.state === 'seat' && g.tut && g.tut.step === 'wait-juan' && (g.boss.phase !== 'home' || g.hands !== 'phone')) return;
  j.t -= dt;
  if (j.t > 0) return;
  if (j.state === 'seat') { j.state = 'squint'; j.t = j.cfg.squint; g.stats.glances++; }
  else if (j.state === 'squint') { j.state = 'stare'; j.t = j.cfg.stare; }
  else { juanSeat(g); checkHands(g, 'juan'); }
}
function juanSeat(g) { g.juan.state = 'seat'; g.juan.t = randRange(g, g.juan.cfg.interval); }

// ---------- 停电（周五起，每天一次） ----------
function isDark(g) { return !!(g.dark && g.dark.on); }
function darkLeft(g) { return isDark(g) ? Math.max(0, g.dark.since + g.lv.dark.dur - g.t) : 0; }
function updateDark(g, dt) {
  const d = g.dark;
  if (!d || d.done) return;
  if (!d.on) {
    // 教学：等老板在屋里、你正在休息时才停电
    if (g.t < g.lv.dark.at || (g.tut && g.tut.step === 'wait-dark' && (g.boss.phase !== 'home' || g.hands !== 'phone'))) return;
    d.on = true; d.since = g.t;
    g.events.push({ type: 'dark' });
    toast(g, t('toast.dark', { n: g.lv.dark.dur }), 2.6);
  } else if (darkLeft(g) <= 0) {
    d.on = false; d.done = true;
    g.events.push({ type: 'light' });
    toast(g, t('toast.light'), 1.8);
  }
}

// ---------- 周边预兆 ----------
// 每多一个人，影子更深一层：老板没法躲在阿姨的影子后面溜过来
function shadowLevel(g) {
  if (isDark(g)) return 0;         // 停电就没有影子
  let s = 0;
  for (const w of g.walkers) {
    if (w.kind === 'hr') continue;   // HR 在身后，不会在桌上投影
    if (w.node === 3) s += C.NEAR_SHADOW;
    if (w.node === 4) s += C.DESK_SHADOW;
  }
  return Math.min(C.MAX_SHADOW, s);
}
// HR 走到身后时，手机屏幕上的反光人影（只在看手机时看得到）
function reflectLevel(g) {
  const h = g.hr;
  if (!h) return 0;
  return h.node === 4 ? C.REFLECT_DESK : h.node === 3 ? C.REFLECT_NEAR : 0;
}
// ---------- 教学 ----------
// 教学每切换一步，同一帧里接着算下一步的提示，提示文字不会闪掉一帧
function updateTutorial(g) {
  g.hint = null;
  for (let i = 0; i < 3 && g.tut; i++) {
    const before = g.tut.step;
    tutorialStep(g);
    if (!g.tut || g.tut.step === before || g.hint) break;
  }
  // 通用：第一次操作手机的提示
  if (!g.hint && !g.frozen && g.act.hint && g.stats.inputs === 0 && g.hands === 'phone' && !g.peek) {
    g.hint = { text: g.act.hint, target: 'phone' };
  }
}

function tutorialStep(g) {
  const tu = g.tut;
  if (tu) {
    const key = tu.day + ':' + tu.step;
    switch (key) {
      // 周一：老板
      case '1:wait-boss':
        if (g.boss.phase === 'out' && g.boss.node === 1) { tu.step = 'peek'; g.frozen = true; }
        break;
      case '1:peek':
        if (handsSafe(g)) { tu.step = 'inspect'; g.frozen = false; }
        else if (g.peek === 'front') tu.step = 'switch';
        else g.hint = { text: t('tut.1.peek'), target: 'front' };
        break;
      case '1:switch':
        if (handsSafe(g)) { tu.step = 'inspect'; g.frozen = false; }
        else if (g.peek !== 'front') tu.step = 'peek';
        else g.hint = { text: t('tut.1.switch'), target: 'toggle' };
        break;
      case '1:inspect':
        if (g.boss.phase === 'home') tu.step = 'resume';
        else if (g.hands === 'keyboard') g.hint = { text: t('tut.1.inspect'), target: null };
        break;
      case '1:resume':
        if (g.hands === 'phone' || g.hands === 'toPhone') g.tut = null;
        else g.hint = { text: t('tut.1.resume'), target: 'toggle' };
        break;

      // 周二：保洁阿姨（假警报）
      case '2:wait-cleaner':
        if (g.cleaner.phase === 'out' && g.cleaner.node === 3 && g.boss.node <= 1) { tu.step = 'peek'; g.frozen = true; }
        break;
      case '2:peek':
        if (handsSafe(g)) { g.tut = null; g.frozen = false; }
        else if (g.peek === 'front') tu.step = 'release';
        else g.hint = { text: t('tut.2.peek'), target: 'front' };
        break;
      case '2:release':
        if (handsSafe(g) || !g.peek) { g.tut = null; g.frozen = false; }
        else g.hint = { text: t('tut.2.release'), target: null };
        break;

      // 周三：同事随机看你
      case '3:wait-juan':
        if (g.juan.state === 'squint') { tu.step = 'peek'; g.frozen = true; }
        break;
      case '3:peek':
        if (handsSafe(g)) { tu.step = 'wait'; g.frozen = false; }
        else if (g.peek === 'side') tu.step = 'switch';
        else g.hint = { text: t('tut.3.peek'), target: 'side' };
        break;
      case '3:switch':
        if (handsSafe(g)) { tu.step = 'wait'; g.frozen = false; }
        else if (g.peek !== 'side') tu.step = 'peek';
        else g.hint = { text: t('tut.3.switch'), target: 'toggle' };
        break;
      case '3:wait':
        if (g.juan.state === 'seat') { g.tut = null; toast(g, t('toast.tut.juan'), 3.5); }
        else if (g.hands === 'keyboard') g.hint = { text: t('tut.3.wait'), target: null };
        break;

      // 周四：HR 从身后来
      case '4:wait-hr':
        if (g.hr.phase === 'out' && g.hr.node === 3 && g.boss.phase === 'home') { tu.step = 'peek'; g.frozen = true; }
        break;
      case '4:peek':
        if (handsSafe(g)) { tu.step = 'wait'; g.frozen = false; }
        else if (g.peek === 'back') tu.step = 'switch';
        else g.hint = { text: t('tut.4.peek'), target: 'back' };
        break;
      case '4:switch':
        if (handsSafe(g)) { tu.step = 'wait'; g.frozen = false; }
        else if (g.peek !== 'back') tu.step = 'peek';
        else g.hint = { text: t('tut.4.switch'), target: 'toggle' };
        break;
      case '4:wait':
        if (g.hr.phase === 'home') g.tut = null;
        else if (g.hands === 'keyboard') g.hint = { text: t('tut.4.wait'), target: null };
        break;

      // 周五：停电
      case '5:wait-dark':
        if (isDark(g)) { tu.step = 'peek'; g.frozen = true; }
        break;
      case '5:peek':
        if (handsSafe(g)) { g.tut = null; g.frozen = false; }
        else if (g.peek === 'front') tu.step = 'release';
        else g.hint = { text: t('tut.5.peek'), target: 'front' };
        break;
      case '5:release':
        if (handsSafe(g) || !g.peek) { g.tut = null; g.frozen = false; toast(g, t('toast.tut.dark'), 3); }
        else g.hint = { text: t('tut.5.release'), target: null };
        break;
    }
  }
}

// ---------- 每帧 ----------
function update(g, dt) {
  if (g.state !== 'play') return;
  if (g.hands === 'toKeyboard' || g.hands === 'toPhone') {
    g.handsT -= dt;
    if (g.handsT <= 0) { g.hands = g.hands === 'toKeyboard' ? 'keyboard' : 'phone'; g.handsT = 0; }
  }
  updateTutorial(g);
  for (const t of g.toasts) t.t -= dt;
  g.toasts = g.toasts.filter(t => t.t > 0);
  if (g.falseAlarmT > 0) g.falseAlarmT -= dt;
  if (g.brokenT > 0) g.brokenT -= dt;
  for (const p of g.pops) p.t += dt;
  g.pops = g.pops.filter(p => p.t < 0.9);
  if (g.frozen) return;

  g.t += dt;
  if (g.hands === 'phone' && !g.peek) {
    if (g.act.input === 'auto') {
      g.moyu += g.act.rate * dt;
      g.readT += dt;
      if (g.readT >= g.act.pageTime - 1e-6) { g.readT = 0; g.page++; }
    } else if (g.act.input === 'hold' && g.holding) {
      g.round += dt;
      if (g.round >= g.act.roundTime - 1e-6) {   // 打满一局：立刻到账，接着打下一局
        g.round = Math.max(0, g.round - g.act.roundTime); g.rounds++; g.contentIndex++;
        g.moyu += g.act.roundGain;
        g.pops.push({ t: 0, round: true });
      }
    }
    g.moyuSeconds += dt;
  }
  for (const w of g.walkers) {
    updateWalker(g, w, dt);
    if (g.state !== 'play') return;
  }
  updateJuan(g, dt);
  updateDark(g, dt);
  if (g.state !== 'play') return;
  cheer(g);
  if (g.t >= daySeconds(g)) finish(g);
}

// 攒够一颗、两颗、三颗星时当场告诉玩家，不用等到下班
function cheer(g) {
  const n = stars(g);
  if (n <= g.cheered) return;
  g.cheered = n;
  toast(g, t('toast.star.' + n), 2);
  g.events.push({ type: 'star', n });
}
function daySeconds(g) { return g.lv.seconds || C.DAY_SECONDS; }

function finish(g) {
  g.t = daySeconds(g);
  g.state = 'done';
  g.peek = null;
  g.result = g.moyu >= g.lv.stars[0] ? 'win' : 'lazy';
}

function stars(g) {
  const s = g.lv.stars;
  return g.moyu >= s[2] ? 3 : g.moyu >= s[1] ? 2 : g.moyu >= s[0] ? 1 : 0;
}

// ---------- 玩家操作 ----------
function toggleHands(g) {
  if (g.state !== 'play') return;
  if (g.hands === 'phone') {
    g.hands = 'toKeyboard'; g.handsDur = g.handsT = g.act.retract;
    g.lastToKeyboardStart = g.t;
    g.events.push({ type: 'work' });
    breakRound(g);
    // 被保洁阿姨吓到了
    const c = g.cleaner;
    if (c && c.node === 3 && g.boss.node <= 1 && !(g.hr && g.hr.node >= 3)) {
      g.falseAlarmT = 1.8; g.stats.falseAlarms++;
      g.events.push({ type: 'praise' });
    }
  } else if (g.hands === 'keyboard') {
    g.hands = 'toPhone'; g.handsDur = g.handsT = C.TO_PHONE_TIME;
    g.events.push({ type: 'rest' });
  }
}

function startPeek(g, dir) {
  if (g.state !== 'play' || g.lv.peeks.indexOf(dir) < 0) return;
  if (g.peek !== dir) { g.stats.peeks++; g.events.push({ type: 'peek' }); }
  g.peek = dir;
  breakRound(g);
}
function endPeek(g, dir) {
  if (!dir || g.peek === dir) g.peek = null;
}

// 打小游戏中断：没打满的这一局白打，已到账的分不动
function breakRound(g) {
  if (g.round > 0.15) g.brokenT = 0.9;   // 刚打完一局就松手，不算白打
  g.round = 0; g.holding = false;
}
// 刷视频：最近 1 秒按了几下
function tapsPerSecond(g) { return g.taps.filter(x => g.t - x < 1).length; }

// kind：tap（按一下，点和上滑都算一次）| holdStart / holdEnd（按住 / 松开，打小游戏用）
function phoneInput(g, kind) {
  if (kind === 'holdEnd') { breakRound(g); return true; }
  if (g.state !== 'play' || g.hands !== 'phone' || g.peek) return false;
  if (g.act.input === 'hold') {
    if (kind !== 'holdStart') return false;
    if (!g.holding) { g.holding = true; g.round = 0; g.brokenT = 0; g.stats.inputs++; }
    return true;
  }
  if (kind !== 'tap' || g.frozen) return false;   // 教学暂停时时间不走，按了也不算
  g.stats.inputs++;
  if (g.act.input === 'auto') { g.page++; g.readT = 0; g.events.push({ type: 'page' }); return true; }
  g.moyu += g.act.perTap;
  g.taps = g.taps.filter(x => g.t - x < 1); g.taps.push(g.t);
  if (g.pops.length < 14) g.pops.push({ t: 0, k: g.stats.inputs });
  if (g.t - g.shownAt >= 1 / g.act.showMax - 1e-6) { g.shownAt = g.t; g.contentIndex++; }
  g.events.push({ type: 'swipe' });
  return true;
}

function revive(g) {
  if (g.state !== 'caught' || g.reviveUsed) return false;
  g.reviveUsed = true;
  g.events.push({ type: 'revive' });
  const by = g.caught && g.caught.by;
  g.state = 'play'; g.caught = null;
  g.hands = 'keyboard'; g.handsT = 0; breakRound(g); g.brokenT = 0;
  if (by === 'juan') { juanSeat(g); toast(g, t('toast.revive.juan'), 2.4); return true; }
  // 抓你的那个人（老板或 HR）转身离开
  const w = g.walkers.find(x => x.kind === by) || g.boss;
  w.phase = 'return'; w.node = 3; w.wait = returnStep(w);
  toast(g, t(w.kind === 'hr' ? 'toast.revive.hr' : 'toast.revive.boss'), 2.4);
  return true;
}

export const Game = {
  create, update, toggleHands, startPeek, endPeek, phoneInput, revive,
  shadowLevel, reflectLevel, isDark, darkLeft, daySeconds, stars, handsSafe, tapsPerSecond,
};
