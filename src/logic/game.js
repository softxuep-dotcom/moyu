import { teaDays } from './decor.js';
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
function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function toast(g, text, dur) { g.toasts.push({ text, t: dur || 1.8, dur: dur || 1.8 }); }

// ---------- 创建 ----------
// 走动的角色（老板、保洁阿姨）
// node：0 在屋里 · 1 门口 · 2 走廊远处 · 3 走廊近处 · 4 你桌前（只有老板）
// phase：home 在屋里等 · out 往外走 · inspect 在桌前检查 · return 往回走
// 这一趟（出门到回屋）还记：outAt 出门时刻、nearAt 走到近处的时刻、seenAt 玩家看到他的时刻、
// cueT 影子或反光在玩家眼前一共多久、mixed 有没有和别人的影子叠在一起（失败三格图和埋点用）
function makeWalker(kind, cfg) {
  return {
    kind, cfg, node: 0, phase: 'home', wait: cfg.firstDelay,
    outAt: null, nearAt: null, seenAt: null, cueT: 0, mixed: false,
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
    peek: null,           // null | front | side | back
    peekT: 0, peekUp: false,  // 这一眼看了多久、手指是不是已经松开（轻点也能看一眼）
    contentIndex: 0,
    taps: [], shownAt: -99,   // 刷视频：最近 1 秒里按的时刻、上次换画面的时刻
    holding: false,           // 打小游戏：是否按住了手机屏幕
    round: 0, rounds: 0,      // 打小游戏：这一局打了多久、打完几局
    clock: 0, lookT: 9, toggleT: 9,   // 画面用：真实时间、两种按钮出现了多久
    gainT: 9, streak: 0,      // 画面反馈：离上一次涨分多久、这一串连点一共涨了多少
    pops: [], brokenT: 0,     // 画面反馈：冒心 / 冒分、这一局白打了
    walkers: [], boss: null, cleaner: null, juan: null, hr: null,
    dark: lv.dark ? { on: false, done: false, since: 0, at: lv.dark.at } : null, // 停电：每天一次
    tut: null, tutEnabled: !!opts.tutorial, hint: null,
    tutCur: null, tutTrail: [],   // 教学走过的步骤（埋点取走）
    events: [], toasts: [],
    falseAlarmT: 0,
    lastToKeyboardStart: -99,
    reviveUsed: false,
    cheered: 0,           // 已经报过几颗星
    caught: null,
    slow: null, clutches: 0, rush: null,   // 千钧一发的慢动作、这一局用过几次；下班前冲刺
    stats: { clutches: 0, dareBonus: 0, closeCalls: 0, falseAlarms: 0, inputs: 0, peeks: 0, glances: 0, looks: { front: 0, side: 0, back: 0 }, firstLook: {} },
  };
  if (teaDays.includes(lv.day)) g.tea = { start: 25 + g.rand()*10, active: false, done: false, returned: -1 };
  g.boss = makeWalker('boss', lv.boss);
  g.walkers.push(g.boss);
  if (lv.cleaner) { g.cleaner = makeWalker('cleaner', lv.cleaner); g.walkers.push(g.cleaner); }
  // HR 和老板一样走 4 站：0 门外 · 1 后门口 · 2 过道中间 · 3 你身后不远 · 4 站在你身后检查
  if (lv.hr) {
    g.hr = makeWalker('hr', lv.hr);
    // 首次遇到 HR 要先有一次清楚的反光，避免她在走廊中途折返，直到老板出现还没见过预兆。
    g.hr.firstApproach = g.tutEnabled && lv.newRoute === 'hr';
    g.walkers.push(g.hr);
  }
  // 同事：seat 工作 → squint 斜眼 → stare 看着你。没有任何预兆，只有看旁边才看得到
  if (lv.juan) g.juan = { cfg: lv.juan, state: 'seat', t: lv.juan.firstDelay, glanceAt: -99, seenAt: null };
  // 第 3 天起，重玩和第 6 天以后开场随机：免得死一次就背下来"第一个影子一定是保洁"。
  // 新人那天第一次玩不随机：按关卡写好的时间，新来的人先单独出场（第一次见面也比后面几天慢）
  if (lv.day >= C.SHUFFLE_FROM && !(opts.tutorial && lv.lesson)) shuffleStart(g);
  // 只有第一天老板有课（2026-12-07 用户定：除了划手机和躲老板，其余让玩家自己摸索）
  if (g.tutEnabled && lv.lesson === 1) {
    g.tut = { day: 1, step: 'start' }; g.tutCur = tutKey(g.tut); g.tutTrail.push(g.tutCur);
    g.lookT = g.toggleT = 0;
    g.frozen = true;   // 第一天：玩家动手之前时间不走
  }
  return g;
}

// 每人第一次出门：4 秒 ~（原定时间 + 最短间隔），平均和原来差不多，但谁先来不一定；停电开始时间也随机
function shuffleStart(g) {
  for (const w of g.walkers) w.wait = randRange(g, [C.SHUFFLE_MIN, w.cfg.firstDelay + w.cfg.interval[0]]);
  if (g.juan) g.juan.t = randRange(g, [C.SHUFFLE_MIN, g.juan.cfg.firstDelay + g.juan.cfg.interval[0]]);
  if (g.dark) g.dark.at = randRange(g, [C.DARK_AT[0], Math.max(C.DARK_AT[0], Math.min(C.DARK_AT[1], daySeconds(g) - g.lv.dark.dur - 10))]);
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
  // 走到近处后中途退回走廊远处：影子没了，过一会儿又出来
  if (w.retreatAt != null && w.phase === 'out' && w.node === 3 && w.nearT - w.wait >= w.retreatAt) {
    w.retreatAt = null; w.stall = null; w.node = 2; w.wait = stepTime(g, w, 2);
    return;
  }
  if (w.wait > 0) return;

  switch (w.phase) {
    case 'home':
      w.phase = 'out'; w.node = 1;
      if (w.kind === 'cleaner' && g.lv.day === 2) w.solo = true;
      w.outAt = g.t; w.nearAt = null; w.seenAt = null; w.cueT = 0; w.mixed = false; w.reported = false; w.busy = false; w.detours = 0; w.look = null; w.mind = 0;
      w.wait = stepTime(g, w, 1);
      break;

    case 'out':
      if (wander(g, w)) break;
      // 假动作：走到一半直接回去
      if (w.kind === 'boss' && (w.node === 2 || w.node === 3) && g.rand() < (w.cfg.fake || 0)) {
        w.phase = 'return'; w.wait = returnStep(w);
        break;
      }
      if (w.node < 3) {
        w.node += 1;
        if (w.node === 3) { w.nearAt = g.t; w.busy = g.hands === 'keyboard' && g.lastToKeyboardStart < w.outAt; }   // 人还没出门就在工作：算不上应对
        w.wait = stepTime(g, w, w.node);
        if (w.node === 3) nearPlan(g, w);
      } else if (inspects(w)) {
        if (w.kind === 'hr') w.firstApproach = false;
        w.node = 4; w.phase = 'inspect';
        w.wait = C.INSPECT_TIME;
        arrives(g, w);
      } else {
        w.phase = 'return'; w.wait = returnStep(w);
      }
      break;

    case 'inspect':
      w.phase = 'return'; w.node = 3; w.wait = returnStep(w);
      if (g.lv.day === 1) g.events.push({ type: 'dodged' });   // 新手关：大字祝贺
      else toast(g, t(w.kind === 'hr' ? 'toast.hr.leave' : 'toast.boss.leave'));
      break;

    case 'return':
      if (w.look) {   // 回去路上站住张望完了：一半接着回去，一半又折回来
        w.look = null;
        if (g.rand() < C.BOSS_MIND.lingerBack) turnBack(g, w); else w.wait = returnStep(w);
        break;
      }
      w.node -= 1;
      if (w.node <= 0) {
        w.node = 0; w.phase = 'home';
        // 教学只检查两次。第一次回屋后由重新拿手机的动作安排出门，第二次回屋就留到下班。
        if (g.lv.day === 1 && g.tutEnabled) {
          w.wait = daySeconds(g);
          break;
        }
        w.wait = randRange(g, w.cfg.interval);
        if (w.kind === 'boss') {   // 老板多出来；没走过来就回去的、或者有时刚回去，一会儿又出来
          const again = !g.tut && (w.nearAt == null || g.rand() < C.BOSS_MIND.again);
          w.wait = again ? randRange(g, C.BOSS_AGAIN) : w.wait * C.BOSS_GAP;
        }
        tripEnd(g, w);
      } else if (!bossMind(g, w)) {
        w.wait = returnStep(w);
      }
      break;
  }
}

// 老板、HR 出了门不一定直接过来：东张西望、直接回去、往回退一步（每走完一步抽一次，见 C.WANDER）
function wanders(g, w) { return (w.kind === 'boss' || w.kind === 'hr') && !w.firstApproach && !g.tut && !g.rush && (w.detours || 0) < C.WANDER.max; }
function wander(g, w) {
  if (w.look) { w.look = null; return false; }   // 看完了，接着走
  if (!wanders(g, w) || w.node > 2) return false;
  const W = C.WANDER, r = g.rand();
  if (r < W.look) { w.detours++; w.look = { t0: g.t }; w.wait = randRange(g, W.lookT); return true; }
  if (r < W.look + W.home) { w.detours++; w.phase = 'return'; w.wait = returnStep(w); return true; }
  if (r < W.look + W.home + W.back && w.node === 2) { w.detours++; w.node = 1; w.wait = stepTime(g, w, 1); return true; }
  return false;
}
// 老板往回走的路上（看过你了、或者没走过来）不一定走远：每退一步抽一次，折回来（回马枪）或者站住张望。每趟一次（C.BOSS_MIND）
function bossMind(g, w) {
  if (w.kind !== 'boss' || (g.lv.day === 1 && g.tutEnabled) || g.rush || (w.mind || 0) >= C.BOSS_MIND.max) return false;
  const M = C.BOSS_MIND, r = g.rand();
  if (r < M.turn) { w.mind = (w.mind || 0) + 1; turnBack(g, w); return true; }
  if (r < M.turn + M.linger) { w.mind = (w.mind || 0) + 1; w.look = { t0: g.t }; w.wait = randRange(g, M.lingerT); return true; }
  return false;
}
// 转身又朝你走过来：从现在这一站接着往前走（到近处照样有影子、照样不会比原来快）
function turnBack(g, w) { w.phase = 'out'; w.wait = stepTime(g, w, w.node); }
// 东张西望时朝哪边（画面用）：-1 / 1，每 0.7 秒换一边
function lookSide(g, w) { return w.look ? (Math.floor((g.t - w.look.t0) / 0.7) % 2 ? -1 : 1) : 0; }
// 在近处停住的那一段（画面用：桌上的影子左右晃，像在张望）
function stalling(w) {
  const s = w.stall;
  if (!s || w.phase !== 'out' || w.node !== 3) return false;
  const e = w.nearT - w.wait;
  return e >= s.at && e < s.at + s.d;
}
// 走到近处这一段的走法：有时停一下（影子停住），有时往回退一点再过来。一定比原来慢，不会更快。
// 老板、HR 还可能中途退回走廊远处（retreatAt），在离到桌前还有 0.6 秒以上时退，不会白白触发千钧一发
function nearPlan(g, w) {
  w.stall = null; w.retreatAt = null;
  if (!g.tut && g.rand() < C.STALL_P) {
    const d = randRange(g, C.STALL);
    w.stall = { at: randRange(g, [0.2, 0.6]) * w.wait, d, back: g.rand() < C.STALL_BACK };
    w.wait += d;
  }
  w.nearT = w.wait;
  if (wanders(g, w) && w.nearT > 1.2 && g.rand() < C.WANDER.retreat) { w.detours++; w.retreatAt = randRange(g, [0.3, Math.max(0.35, w.nearT - 0.6)]); }
}
// 走廊近处这一段走了几成（0 刚到 → 1 要到桌前 / 要走开）：影子、反光越来越深，胆量倍率也看它。往回走时从 1 退到 0
function nearK(w) {
  if (w.node === 4) return 1;
  if (w.node !== 3) return 0;
  if (w.phase !== 'out') return clamp01(w.wait / returnStep(w));
  if (!w.nearT) return 0.5;
  const s = w.stall, e = w.nearT - w.wait;
  if (!s) return clamp01(e / w.nearT);
  const total = w.nearT - s.d;
  if (e < s.at) return clamp01(e / total);
  if (e < s.at + s.d) return clamp01(s.at / total - (s.back ? 0.3 * Math.sin(Math.PI * (e - s.at) / s.d) : 0));
  return clamp01((e - s.d) / total);
}
// 胆量倍率：看得见的危险越大涨得越快（影子 / 反光出来 ×2，深过 6 成或两个人 ×3；下班冲刺 ×3）
function dare(g) {
  if (g.rush) return C.RUSH_MULT;
  if (g.tea && g.tea.active) return 1;
  let n = 0, k = 0;
  for (const w of g.walkers) {
    if (w.node !== 3 || (w.kind !== 'hr' && isDark(g))) continue;
    n++; k = Math.max(k, nearK(w));
  }
  return n === 0 ? 1 : (n > 1 || k >= C.DARE_DARK) ? 3 : 2;
}

// 结算只统计冒险多赚的分数。冲刺和特殊奖励单算。
function earn(g, base, multiplier) {
  const points = base * multiplier;
  g.moyu += points;
  if (multiplier > 1 && !g.rush) g.stats.dareBonus += points - base;
  return points;
}

// ---------- 千钧一发 ----------
// 马上要被看到、手机还在手上（或者正在收、来不及）：时间慢下来，给一次机会。每局 CLUTCH_MAX 次，上课和冲刺时没有
function clutchCheck(g) {
  if (g.slow || g.tut || g.rush || g.clutches >= C.CLUTCH_MAX || g.hands === 'keyboard' || (g.tea && g.tea.active)) return;
  let who = null, left = 9;
  for (const w of g.walkers) if (inspects(w) && w.phase === 'out' && w.node === 3 && w.wait <= C.CLUTCH_LEAD) { who = w.kind; left = w.wait; }
  const j = g.juan;
  if (!who && j && j.state === 'stare' && j.t <= C.CLUTCH_LEAD) { who = 'juan'; left = j.t; }
  if (!who || (g.hands === 'toKeyboard' && g.handsT <= left)) return;   // 正在收、来得及：不用救
  g.clutches++;
  g.slow = { who, t: 0, saved: false };
  g.events.push({ type: 'clutch', who });
  if (g.hands === 'toKeyboard') clutchSave(g);   // 已经在收了，只是慢了一点：直接算救回来
}
function clutchSave(g) { g.slow.saved = true; g.hands = 'keyboard'; g.handsT = 0; }
function clutchPending(g) {
  const s = g.slow;
  if (s.who === 'juan') return !!g.juan && g.juan.state === 'stare';
  const w = g.walkers.find(x => x.kind === s.who);
  return !!w && w.phase === 'out' && w.node === 3;
}

// ---------- 下班前冲刺 ----------
// 最后 RUSH_SECS 秒：老板下班，所有人回去，不会再被抓；拿着手机 ×3
function startRush(g) {
  g.rush = { t: 0 };
  g.slow = null;
  if (g.tea) { g.tea.active = false; g.tea.done = true; }
  for (const w of g.walkers) {
    if (w.phase === 'out' || w.phase === 'inspect') { w.phase = 'return'; if (w.node === 4) w.node = 3; w.wait = returnStep(w); }
    w.reported = true;   // 这一趟没走完，不算见面
  }
  if (g.juan) g.juan.state = 'seat';
  if (g.dark) { if (g.dark.on) g.events.push({ type: 'light' }); g.dark.on = false; g.dark.done = true; g.dark.reported = true; }
  g.events.push({ type: 'rush' });
}

function arrives(g, w) {
  checkHands(g, w.kind);
  if (g.state === 'play') g.events.push({ type: 'arrive', who: w.kind }); // 已经安全，只是“他就站在旁边”
}

// 有人看过来的那一刻：没在工作就输，刚收好手机算险险过关
function checkHands(g, by) {
  if (g.hands !== 'keyboard') { catchPlayer(g, by); return; }
  if (g.slow && g.slow.who === by) {   // 慢动作里切回来了：千钧一发
    g.slow = null;
    g.moyu += C.CLUTCH_BONUS; gain(g, C.CLUTCH_BONUS, true); g.stats.clutches++;
    g.events.push({ type: 'clutch-saved', who: by });
    return;
  }
  const settledAt = g.lastToKeyboardStart + g.act.retract;
  if (g.t - settledAt < C.CLOSE_CALL_WINDOW) {
    g.stats.closeCalls++;
    g.events.push({ type: 'phew' });
    toast(g, t('toast.close'));
  }
}

function catchPlayer(g, by) {
  g.state = 'caught';
  if (g.slow) { g.events.push({ type: 'clutch-missed', who: g.slow.who }); g.slow = null; }
  const why = caughtWhy(g, by);
  g.caught = { by, why, cue: caughtCue(g, by, why), snap: snapshot(g) };
  // 埋点：这一趟是怎么被抓的（看过没有）
  const w = g.walkers.find(x => x.kind === by), seen = by === 'juan' ? g.juan.seenAt != null : !!w && w.seenAt != null;
  if (by === 'hr' || by === 'juan') { if (w) w.reported = true; g.events.push({ type: 'trip', who: by, action: 'caught-' + (seen ? 'look' : 'blind') }); }
  if (by === 'boss' && g.dark && g.dark.on && !g.dark.reported) { g.dark.reported = true; g.events.push({ type: 'trip', who: 'dark', action: 'caught' }); }
  g.peek = null;
  g.events.push({ type: 'caught', by });
}

// 被抓的原因（失败三格图和埋点用，设计文档 5.2d），从上往下对：
// late 切晚了：手机正在收 · early 拿回太早：这一趟切过工作又拿起来 · saw 看到了没切 ·
// no-cue 没有预兆：同事、停电、影子或反光在眼前不到 0.4 秒 · no-look 有预兆，没看也没切
const CUE_MIN = 0.4;
function caughtWhy(g, by) {
  if (g.hands === 'toKeyboard') return 'late';
  if (by === 'juan') {
    const j = g.juan;
    if (g.lastToKeyboardStart >= j.glanceAt) return 'early';
    return j.seenAt != null ? 'saw' : 'no-cue';
  }
  const w = g.walkers.find(x => x.kind === by);
  if (!w) return null;
  if (w.outAt != null && g.lastToKeyboardStart >= w.outAt) return 'early';
  if (w.seenAt != null) return 'saw';
  return w.cueT < CUE_MIN ? 'no-cue' : 'no-look';
}
// 没有预兆时是哪一种：dark 停电 · elsewhere 一直在看别处 · none 同事本来就没有
function caughtCue(g, by, why) {
  if (why !== 'no-cue') return null;
  if (by === 'juan') return 'none';
  return isDark(g) || (g.dark && g.dark.on) ? 'dark' : 'elsewhere';
}
const LOOK_AT = { boss: 'front', cleaner: 'front', hr: 'back' };
// 每帧记：玩家有没有看到他、影子或反光在眼前多久
function trackTrips(g, dt) {
  const shadows = g.walkers.filter(w => w.kind !== 'hr' && w.node >= 3).length;
  for (const w of g.walkers) {
    if (w.phase === 'home') continue;
    if (g.peek === LOOK_AT[w.kind] && w.node >= 1 && w.seenAt == null) w.seenAt = g.t;
    const cue = w.node >= 3 && !g.peek && (w.kind === 'hr' ? g.hands === 'phone' : !isDark(g));
    if (cue) w.cueT += dt;
    if (w.kind !== 'hr' && w.node >= 3 && shadows > 1) w.mixed = true;
  }
  const j = g.juan;
  if (j && j.state !== 'seat' && g.peek === 'side' && j.seenAt == null) j.seenAt = g.t;
}

// 第二天：抬头确认过保洁，且她这趟出门以来一直拿着手机、老板一直在屋里。
function cleanerSafe(g) {
  const c = g.cleaner;
  return !!c?.solo && c.node === 3 && c.seenAt != null && g.boss.phase === 'home'
    && g.hands === 'phone' && g.state === 'play' && !g.rush;
}
function updateCleanerBonus(g) {
  const c = g.cleaner;
  if (!c.solo) return;
  if (g.boss.phase !== 'home' || g.hands !== 'phone') c.solo = false;
  if (g.cleanerRewarded || c.phase !== 'return' || g.peek || !cleanerSafe(g)) return;
  g.cleanerRewarded = true;
  g.moyu += C.CLEANER_BONUS;
  gain(g, C.CLEANER_BONUS, true);
  g.events.push({ type: 'cleaner-bonus', n: C.CLEANER_BONUS });
}
// 每趟走完报一次玩家是怎么应对的（埋点 meet：app.js 只报每个人前几次见面，看玩家能不能自己摸出来）。
// 保洁：look / blind（看没看前方）- work / keep（切没切）；mixed 和别人的影子叠在一起，切了也对。
// HR：没抓到就是切了，look-work / blind-work；被抓在 catchPlayer 里报。busy：人出门前就在工作，不报
function tripEnd(g, w) {
  if (w.reported || w.nearAt == null || w.kind === 'boss') return;   // 假出门没走近，不算一趟
  w.reported = true;
  if (w.busy) return;
  const look = w.seenAt != null ? 'look' : 'blind';
  const action = w.kind === 'cleaner' ? (w.mixed ? 'mixed' : look + '-' + (g.lastToKeyboardStart >= w.outAt ? 'work' : 'keep')) : look + '-work';
  g.events.push({ type: 'trip', who: w.kind, action });
}

function snapshot(g) {
  return {
    lv: g.lv,
    dark: isDark(g), peek: g.peek,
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
  j.t -= dt;
  if (j.t > 0) return;
  if (j.state === 'seat') { j.state = 'squint'; j.t = j.cfg.squint; g.stats.glances++; j.glanceAt = g.t; j.seenAt = null; }
  else if (j.state === 'squint') { j.state = 'stare'; j.t = j.cfg.stare; }
  else {
    const busy = g.hands === 'keyboard' && g.lastToKeyboardStart < j.glanceAt, look = j.seenAt != null ? 'look' : 'blind';
    juanSeat(g); checkHands(g, 'juan');
    if (g.state === 'play' && !busy) g.events.push({ type: 'trip', who: 'juan', action: look + '-work' });
  }
}
function juanSeat(g) { g.juan.state = 'seat'; g.juan.t = randRange(g, g.juan.cfg.interval); }

// ---------- 停电（周五起，每天一次） ----------
function isDark(g) { return !!(g.dark && g.dark.on); }
function darkLeft(g) { return isDark(g) ? Math.max(0, g.dark.since + g.lv.dark.dur - g.t) : 0; }
function updateDark(g, dt) {
  const d = g.dark;
  if (!d || d.done) return;
  if (!d.on) {
    if ((g.tea && (!g.tea.done || g.clock-g.tea.returned<10)) || g.t < g.dark.at) return;
    d.on = true; d.since = g.t;
    g.events.push({ type: 'dark' });
    toast(g, t('toast.dark', { n: g.lv.dark.dur }), 2.6);
  } else if (darkLeft(g) <= 0) {
    d.on = false; d.done = true;
    g.events.push({ type: 'light' });
    // 停电这段看了几次前方（没有影子，只能自己看）
    if (!d.reported) { d.reported = true; const n = d.looks || 0; g.events.push({ type: 'trip', who: 'dark', action: n === 0 ? 'look-0' : n <= 2 ? 'look-1-2' : 'look-3+' }); }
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
    if (w.node === 3) s += C.NEAR_SHADOW[0] + (C.NEAR_SHADOW[1] - C.NEAR_SHADOW[0]) * nearK(w);
    if (w.node === 4) s += C.DESK_SHADOW;
  }
  return Math.min(C.MAX_SHADOW, s);
}
// HR 走到身后时，手机屏幕上的反光人影（只在看手机时看得到）
function reflectLevel(g) {
  const h = g.hr;
  if (!h) return 0;
  return h.node === 4 ? C.REFLECT_DESK : h.node === 3 ? C.REFLECT_NEAR[0] + (C.REFLECT_NEAR[1] - C.REFLECT_NEAR[0]) * nearK(h) : 0;
}
// ---------- 教学 ----------
// 教学每切换一步，同一帧里接着算下一步的提示，提示文字不会闪掉一帧
function tutKey(tu) { return tu ? tu.day + ':' + tu.step + (tu.again && (tu.step === 'resume' || tu.step === 'inspect') ? '2' : '') : null; }
function updateTutorial(g) {
  g.hint = null;
  for (let i = 0; i < 3 && g.tut; i++) {
    const before = g.tut.step;
    tutorialStep(g);
    const k = tutKey(g.tut);
    if (k !== g.tutCur) { g.tutCur = k; g.tutTrail.push(k); }   // 埋点按这个流水报，同一帧里走过的步骤也不漏
    if (!g.tut || g.tut.step === before || g.hint) break;
  }
  // 通用：第一次操作手机的提示
  if (!g.hint && !g.frozen && g.act.hint && g.stats.inputs === 0 && g.hands === 'phone' && !g.peek) {
    if (g.act.input === 'hold') g.hint = { text: g.act.hint, target: 'phone' };
    else if (g.t > 2 && g.lv.day <= 2) g.hint = { target: 'phone', quiet: true };   // 刷视频拿着就涨，第三天起不再提示去点（2026-12-07 用户定）
  }
}

function tutorialStep(g) {
  const tu = g.tut;
  if (tu) {
    const key = tu.day + ':' + tu.step;
    switch (key) {
      // 周一：老板
      case '1:start':
        if (handsSafe(g)) { tu.step = 'wait-boss'; g.frozen = false; }
        else g.hint = { text: t('tut.1.start'), target: 'phone' };
        break;
      case '1:wait-boss':
        // 停在老板已经走近、桌上有影子的时候：切回工作后只剩最后一段路，不用干等
        if (g.boss.phase === 'out' && g.boss.node === 3) { tu.step = 'peek'; g.frozen = true; }
        break;
      case '1:peek':
        if (handsSafe(g)) { tu.step = 'inspect'; g.frozen = false; }
        else if (g.peek === 'front') tu.step = 'switch';
        else g.hint = { text: t('tut.1.peek'), target: 'front' };
        break;
      case '1:switch':
        if (handsSafe(g)) { tu.step = 'inspect'; g.frozen = false; }
        else g.hint = { text: t('tut.1.switch'), target: 'toggle' };
        break;
      case '1:inspect':
        // 这一步「继续休息」藏着（shows），老板一转身就出来
        if (g.boss.phase === 'return' || g.boss.phase === 'home') tu.step = 'resume';
        break;
      case '1:resume':
        if (g.hands === 'phone' || g.hands === 'toPhone') {
          if (tu.again) g.tut = null;
          else {
            tu.step = 'wait-shadow';
            tu.nextExit = g.t + C.TUT_RETURN_DELAY;
          }
        }
        else g.hint = { text: t('tut.1.resume'), target: 'toggle' };
        break;
      // 老板第二次来：认识桌上的影子
      case '1:wait-shadow':
        if (g.boss.phase === 'home' && g.t >= tu.nextExit) g.boss.wait = 0;
        if (g.boss.phase === 'out' && g.boss.node === 3) { tu.step = 'dodge'; tu.t = 0; }
        break;
      case '1:dodge':
        // 不停住，只放慢；先等玩家自己反应，等不到才提示；快来不及了再停
        g.frozen = !handsSafe(g) && g.boss.wait < g.act.retract + 0.3;
        if (handsSafe(g)) { tu.step = 'inspect'; tu.again = true; }
        else if (tu.t > C.TUT_WAIT || g.frozen) g.hint = { text: t('tut.1.shadow'), target: 'toggle' };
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
  if (g.tut) g.tut.t = (g.tut.t || 0) + dt;
  updateTutorial(g);
  g.clock += dt;
  g.lookT = shows(g, 'look') ? g.lookT + dt : 0;        // 藏起来再出现时重新弹一下
  g.toggleT = shows(g, 'toggle') ? g.toggleT + dt : 0;
  for (const t of g.toasts) t.t -= dt;
  g.toasts = g.toasts.filter(t => t.t > 0);
  if (g.falseAlarmT > 0) g.falseAlarmT -= dt;
  if (g.brokenT > 0) g.brokenT -= dt;
  if (g.peek) {
    g.peekT += dt;
    if (g.peekUp && !lookHeld(g) && g.peekT >= (g.frozen ? C.TAP_LOOK_TUT : C.TAP_LOOK)) g.peek = null;
  }
  g.gainT += dt;
  for (const p of g.pops) p.t += dt;
  g.pops = g.pops.filter(p => p.t < 0.9);
  if (g.frozen) return;

  const tea = g.tea;
  if (tea && !tea.done && !tea.active && g.t >= tea.start) {
    tea.active = true;
    for (const w of [g.boss,g.hr].filter(Boolean)) Object.assign(w, makeWalker(w.kind,w.cfg));
    if (g.juan) Object.assign(g.juan,{state:'seat',t:3,seenAt:null});
    g.events.push({type:'tea-start'});
  }
  if (tea?.active && g.t >= tea.start + 20) {
    tea.active = false; tea.done = true; tea.returned = g.clock;
    for (const w of [g.boss,g.hr].filter(Boolean)) w.wait = 0;
    // 下午茶结束时不放慢、不伸手（2026-12-07 起只有第一天老板有课），只记玩家当时手里拿的是什么
    g.events.push({type:'tea-end',action:g.hands === 'phone' ? 'phone' : 'self'});
  }
  if (!g.rush && !g.tut && g.t >= daySeconds(g) - C.RUSH_SECS) startRush(g);
  if (g.rush) g.rush.t += dt;
  if (g.slow) { g.slow.t += dt; if (!g.slow.saved) dt *= C.CLUTCH_SLOW; }
  if (g.tut && g.tut.step === 'dodge') dt *= C.TUT_SLOW;
  g.t += dt;
  const m = dare(g); g.dare = m;
  if (g.hands === 'phone' && !g.peek) {
    g.phoneT = (g.phoneT || 0) + dt;   // 拿着手机的总秒数（调试面板算平均点击速度用）
    if (g.act.perSec) earn(g, g.act.perSec * dt, m);
    if (m > 1 && !g.rush) g.stats.dareT = (g.stats.dareT || 0) + dt;   // 敢不敢贪（埋点）   // 刷视频：拿着手机看就自动涨，点屏幕再额外加
    if (g.act.input === 'hold' && g.holding) {
      g.round += dt;
      if (g.round >= g.act.roundTime - 1e-6) {   // 打满一局：立刻到账，接着打下一局
        g.round = Math.max(0, g.round - g.act.roundTime); g.rounds++; g.contentIndex++;
        gain(g, earn(g, g.act.roundGain, m), true);
      }
    }
    // 休息了多少分钟（结算、分享用）：只算真在刷、真在打的时间，拿着手机发呆不算
    const busy = g.act.input === 'hold' ? g.holding : true;   // 刷视频现在拿着就涨，拿着就算
    if (busy) g.moyuSeconds += dt;
  }
  for (const w of g.walkers) {
    if (tea?.active && w.kind !== 'cleaner') continue;
    if (g.rush && w.phase === 'home') continue;
    const quick = w.kind === 'boss' && g.tut && (
      (w.phase === 'inspect' && g.tut.step === 'inspect') || (w.phase === 'return' && !g.tut.again)
    );
    updateWalker(g, w, quick ? dt * C.TUT_INSPECT : dt);
    if (g.state !== 'play') return;
  }
  if (!tea?.active && !g.rush) updateJuan(g, dt);
  updateDark(g, dt);
  if (g.state !== 'play') return;
  if (g.slow && !clutchPending(g)) g.slow = null;   // 老板走到一半折回去了
  clutchCheck(g);
  trackTrips(g, dt);
  if (g.lv.day === 2) updateCleanerBonus(g);
  cheer(g);
  // 拿到三星直接过关（2026-12-04 用户定）；还在上课就等课上完
  if (g.t >= daySeconds(g) || (stars(g) === 3 && !g.tut)) finish(g);
}

// 攒够一颗、两颗、三颗星时当场告诉玩家，不用等到下班
function cheer(g) {
  const n = stars(g);
  if (n <= g.cheered) return;
  g.cheered = n;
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
// 第一天教学：按钮用到时才出现。老板走近了才有「看」，看到人才有「切回工作」；
// 切回工作后「继续休息」先藏起来，老板转身才出来（1.0 数据：这时点了被抓是第一天最大的流失）
function shows(g, what) {
  const s = g.tut && g.tut.day === 1 && g.tut.step;
  return !(s === 'start' || s === 'wait-boss' || (what === 'toggle' && (s === 'peek' || s === 'inspect')));
}
function toggleHands(g) {
  if (g.state !== 'play' || !shows(g, 'toggle')) return;
  if (g.peekUp) g.peek = null;
  if (g.slow && !g.slow.saved && (g.hands === 'phone' || g.hands === 'toPhone')) {   // 慢动作里按下去：手机直接收好
    g.lastToKeyboardStart = g.t; g.events.push({ type: 'work' }); breakRound(g);
    clutchSave(g);
    return;
  }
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
  if (g.state !== 'play' || g.lv.peeks.indexOf(dir) < 0 || !shows(g, 'look')) return;
  if (g.peek !== dir) {
    g.stats.peeks++; g.stats.looks[dir]++;
    if (g.stats.firstLook[dir] == null) g.stats.firstLook[dir] = g.t;
    if (isDark(g) && dir === 'front') g.dark.looks = (g.dark.looks || 0) + 1;
    g.events.push({ type: 'peek' });
  }
  g.peek = dir; g.peekT = 0; g.peekUp = false;
  breakRound(g);
}
// 教学里看到人以后：画面一直留着，等玩家点「切回工作」，松手不会退回去
function lookHeld(g) { return !!g.tut && g.frozen && g.tut.step === 'switch'; }
// 松开「看」。轻点一下（按得很短）也能看清：画面多留一会儿，再点别的地方马上收起。不给 dir = 强制收起
function endPeek(g, dir) {
  if (dir && g.peek !== dir) return;
  if (dir && g.peek && (lookHeld(g) || g.peekT < C.TAP_MAX)) { g.peekUp = true; return; }
  g.peek = null;
}

// 打小游戏中断：没打满的这一局白打，已到账的分不动
// 涨分的画面反馈：手机上冒出 +几、一颗心飞到进度条、进度条跳一下
let popId = 0;
function gain(g, n, round) {
  g.streak = (g.gainT < 0.9 ? g.streak : 0) + n;
  g.gainT = 0;
  if (round || g.pops.length < 14) g.pops.push({ t: 0, k: ++popId, n, round: !!round });
}
function breakRound(g) {
  if (g.round > 0.15) g.brokenT = 0.9;   // 刚打完一局就松手，不算白打
  g.round = 0; g.holding = false;
}
// 刷视频：最近 1 秒按了几下
function tapsPerSecond(g) { return g.taps.filter(x => g.t - x < 1).length; }

// kind：tap（按一下，点和上滑都算一次）| holdStart / holdEnd（按住 / 松开，打小游戏用）
function phoneInput(g, kind) {
  if (kind === 'holdEnd') { breakRound(g); return true; }
  if (g.state === 'play' && g.peek && g.peekUp && !lookHeld(g)) g.peek = null;   // 点过「看」之后再点手机：马上收起，接着休息
  if (g.tut && g.tut.step === 'start' && g.hands === 'phone' && !g.peek) { g.tut.step = 'wait-boss'; g.frozen = false; }
  if (g.state !== 'play' || g.hands !== 'phone' || g.peek) return false;
  if (g.act.input === 'hold') {
    if (kind !== 'holdStart') return false;
    if (!g.holding) { g.holding = true; g.round = 0; g.brokenT = 0; g.stats.inputs++; }
    return true;
  }
  if (kind !== 'tap' || g.frozen) return false;   // 教学暂停时时间不走，按了也不算
  g.stats.inputs++;
  if (g.tut) g.tut.lastIn = g.t;
  const n = earn(g, g.act.perTap, dare(g));
  g.taps = g.taps.filter(x => g.t - x < 1); g.taps.push(g.t);
  gain(g, n);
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
  shows, returnStep, shadowLevel, reflectLevel, cleanerSafe, dare, nearK, lookSide, stalling, isDark, darkLeft, daySeconds, stars, handsSafe, tapsPerSecond,
};
