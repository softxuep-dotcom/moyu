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
function toast(g, text, dur) { g.toasts.push({ text, t: dur || 1.8 }); }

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
    tut: null, tutEnabled: !!opts.tutorial, hint: null, judged: {},
    tutCur: null, tutTrail: [],   // 教学走过的步骤（埋点取走）
    events: [], toasts: [],
    falseAlarmT: 0,
    lastToKeyboardStart: -99,
    reviveUsed: false,
    cheered: 0,           // 已经报过几颗星
    caught: null,
    stats: { closeCalls: 0, falseAlarms: 0, inputs: 0, peeks: 0, glances: 0 },
  };
  if (teaDays.includes(lv.day)) g.tea = { start: 25 + g.rand()*10, active: false, done: false, returned: -1 };
  g.boss = makeWalker('boss', lv.boss);
  g.walkers.push(g.boss);
  if (lv.cleaner) { g.cleaner = makeWalker('cleaner', lv.cleaner); g.walkers.push(g.cleaner); }
  // HR 和老板一样走 4 站：0 门外 · 1 后门口 · 2 过道中间 · 3 你身后不远 · 4 站在你身后检查
  if (lv.hr) { g.hr = makeWalker('hr', lv.hr); g.walkers.push(g.hr); }
  // 同事：seat 工作 → squint 斜眼 → stare 看着你。没有任何预兆，只有看旁边才看得到
  if (lv.juan) g.juan = { cfg: lv.juan, state: 'seat', t: lv.juan.firstDelay, glanceAt: -99, seenAt: null };
  // 第 3 天起，不上课的局（重玩、死了重来、第 6 天以后）开场随机：免得死一次就背下来"第一个影子一定是保洁"
  if (lv.day >= C.SHUFFLE_FROM && !(opts.tutorial && lv.lesson)) shuffleStart(g);
  if (g.tutEnabled) {
    // tut.day 是课号（1 老板 2 保洁 3 同事 4 HR 5 停电），1.1 起不等于第几天，见关卡的 lesson
    const first = { 1: 'start', 2: 'wait-cleaner', 3: 'wait-juan', 4: 'wait-hr', 5: 'wait-dark' }[lv.lesson];
    if (first) { g.tut = { day: lv.lesson, step: first }; g.tutCur = tutKey(g.tut); g.tutTrail.push(g.tutCur); }
    if (first === 'start') g.lookT = g.toggleT = 0;
    g.frozen = first === 'start';   // 第一天：玩家动手之前时间不走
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
  if (w.wait > 0) return;

  switch (w.phase) {
    case 'home':
      w.phase = 'out'; w.node = 1;
      w.outAt = g.t; w.nearAt = null; w.seenAt = null; w.cueT = 0; w.mixed = false;
      w.wait = stepTime(g, w, 1);
      break;

    case 'out':
      // 假动作：走到一半直接回去
      if (w.kind === 'boss' && (w.node === 2 || w.node === 3) && !lesson2(g) && g.rand() < (w.cfg.fake || 0)) {
        w.phase = 'return'; w.wait = returnStep(w);
        break;
      }
      if (w.node < 3) {
        w.node += 1;
        if (w.node === 3) w.nearAt = g.t;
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
      if (g.lv.day === 1) g.events.push({ type: 'dodged' });   // 新手关：大字祝贺
      else toast(g, t(w.kind === 'hr' ? 'toast.hr.leave' : 'toast.boss.leave'));
      break;

    case 'return':
      w.node -= 1;
      if (w.node <= 0) {
        w.node = 0; w.phase = 'home';
        w.wait = randRange(g, w.cfg.interval);
        tripEnd(g, w);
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
  if (g.tea?.guided) { g.tea.guided = false; g.events.push({type:'tea-end',action:'caught'}); }
  g.state = 'caught';
  const why = caughtWhy(g, by);
  g.caught = { by, why, cue: caughtCue(g, by, why), snap: snapshot(g) };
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
// 上完保洁的课以后，她第二次走过来：看过没有、切没切（只在上课的那一局记，另一个人的影子同时在就不记）
function tripEnd(g, w) {
  if (w.kind !== 'cleaner' || g.judged.cleaner == null || w.outAt === g.judged.cleaner || g.judged.cleaner2 || w.nearAt == null) return;
  g.judged.cleaner2 = true;
  if (w.mixed) return;
  const look = w.seenAt != null ? 'look' : 'blind', work = g.lastToKeyboardStart >= w.nearAt ? 'work' : 'play';
  g.events.push({ type: 'judge', what: 'cleaner-2', action: look + '-' + work });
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
  if (j.state === 'seat') { j.state = 'squint'; j.t = j.cfg.squint; g.stats.glances++; j.glanceAt = g.t; j.seenAt = null; }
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
    if ((g.tea && (!g.tea.done || g.clock-g.tea.returned<10)) || g.t < g.dark.at || (g.tut && g.tut.step === 'wait-dark' && (g.boss.phase !== 'home' || g.hands !== 'phone'))) return;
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
    else if (g.t > 2) g.hint = { target: 'phone', quiet: true };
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
        if (g.hands === 'phone' || g.hands === 'toPhone') { if (tu.again) g.tut = null; else tu.step = 'wait-shadow'; }
        else g.hint = { text: t('tut.1.resume'), target: 'toggle' };
        break;
      // 老板第二次来：认识桌上的影子
      case '1:wait-shadow':
        if (g.boss.phase === 'out' && g.boss.node === 3) { tu.step = 'dodge'; tu.t = 0; }
        break;
      case '1:dodge':
        // 不停住，只放慢；先等玩家自己反应，等不到才提示；快来不及了再停
        g.frozen = !handsSafe(g) && g.boss.wait < g.act.retract + 0.3;
        if (handsSafe(g)) { tu.step = 'inspect'; tu.again = true; }
        else if (tu.t > C.TUT_WAIT || g.frozen) g.hint = { text: t('tut.1.shadow'), target: 'toggle' };
        break;

      // 保洁（1.1 起第三天）：无字的课，设计文档 5.2d。影子来了 → 看前方 → 是她 → 接着玩 → 她走了 → 下一个影子是老板
      case '2:wait-cleaner':
        if (g.cleaner.phase === 'out' && g.cleaner.node === 3 && g.boss.node <= 1 && !(g.hr && g.hr.node >= 1)) {
          tu.m0 = g.moyu;
          if (g.cleaner.seenAt != null) carry(g, tu);   // 影子来之前就已经看到她了
          else { tu.step = 'peek'; tu.t = 0; }
        }
        break;
      case '2:peek':
        // 放慢；1.5 秒没反应才伸手；伸手 3 秒后还没看就停住
        g.frozen = tu.t > C.TUT_WAIT + 3;
        if (g.peek === 'front') { tu.step = 'see'; tu.t = 0; g.frozen = false; }
        else if (handsSafe(g)) { tu.step = 'dodged'; tu.t = 0; g.frozen = false; }
        else if (tu.t > C.TUT_WAIT) g.hint = { target: 'front', quiet: true };
        break;
      case '2:dodged':   // 先躲了：没做错，带他看一眼
        if (g.peek === 'front') { tu.step = 'see'; tu.t = 0; }
        else if (tu.t > C.TUT_WAIT) g.hint = { target: 'front', quiet: true };
        break;
      case '2:see':      // 前方是她：绿框 + 手机 ✓，低头就接着玩
        if (!g.peek) carry(g, tu);
        break;
      case '2:carry':
        // 她等玩家在影子下点够 5 下（打小游戏按住 2 秒）才走
        if (g.act.input === 'hold' ? tu.held >= 2 : g.stats.inputs - tu.n0 >= 5) {
          tu.step = 'leave'; tu.t = 0; tu.gained = g.moyu - tu.m0;
          g.cleaner.wait = 0;   // 拖完了，转身走
          g.gainT = 9; gain(g, Math.max(0.1, tu.gained), true);
        } else if (g.hands !== 'phone' && g.hands !== 'toPhone') g.hint = { target: 'toggle', quiet: true };
        else if (g.hands === 'phone' && !g.peek && g.t - tu.lastIn > 1) g.hint = { target: 'phone', quiet: true };
        break;
      case '2:leave':    // 影子滑开、变淡，进度条闪绿
        if (g.cleaner.node < 3 || g.cleaner.phase === 'home') { tu.step = 'wait-boss'; tu.t = 0; g.judged.cleaner = g.cleaner.outAt; }
        break;
      case '2:wait-boss':
        if (g.boss.phase === 'out' && g.boss.node === 3) {
          if (handsSafe(g)) { endLesson2(g, 'blind-work'); break; }
          if (g.cleaner.node <= 1 && !(g.hr && g.hr.node >= 1)) { tu.step = 'boss'; tu.t = 0; }
        }
        break;
      case '2:boss':     // 一模一样的影子，这次是老板：放慢，看了就留住画面
        g.frozen = !handsSafe(g) && g.boss.wait < g.act.retract + 0.3;
        if (handsSafe(g)) endLesson2(g, tu.hinted ? 'after-hint' : 'blind-work');
        else if (g.peek === 'front') { tu.step = 'boss-seen'; tu.t = 0; g.frozen = true; }
        else if (tu.t > C.TUT_WAIT || g.frozen) { g.hint = { target: 'front', quiet: true }; tu.hinted = true; }
        break;
      case '2:boss-seen':
        if (handsSafe(g)) endLesson2(g, tu.hinted ? 'after-hint' : 'look-work');
        else if (tu.t > 0.8) { g.hint = { target: 'toggle', quiet: true }; tu.hinted = true; }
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

function carry(g, tu) { tu.step = 'carry'; tu.t = 0; tu.n0 = g.stats.inputs; tu.held = 0; tu.lastIn = g.t; }
function endLesson2(g, action) {
  g.events.push({ type: 'judge', what: 'cleaner-lesson-boss', action });
  g.tut = null; g.frozen = false;
}
// 上课时只有今天的新人在动，其他人原地等（规则 3）；时钟只在手机拿在手上时走
function lesson2(g) { return g.tut && g.tut.day === 2 && g.tut.step; }
const L2_ALL = { peek: 1, dodged: 1, see: 1, carry: 1 }, L2_CLOCK = { peek: 1, dodged: 1, see: 1, carry: 1, leave: 1 };
function holds(g, w) {
  const s = lesson2(g);
  if (!s) return false;
  if (L2_ALL[s]) return true;
  if (s === 'leave') return w.kind !== 'cleaner';
  if (s === 'boss' || s === 'boss-seen') return w.kind !== 'boss';
  return false;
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
    if (g.peekUp && !lookHeld(g) && g.peekT >= (g.frozen ? C.TAP_LOOK_TUT : lesson2(g) === 'see' ? C.TUT_SEE : C.TAP_LOOK)) g.peek = null;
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
    tea.guided = g.teaLesson && g.hands === 'phone';
    if (!tea.guided) g.events.push({type:'tea-end',action:g.hands === 'phone' ? 'phone' : 'self'});
  }
  if (tea?.guided) {
    if (g.hands !== 'phone') {
      g.events.push({type:'tea-end',action:g.clock-tea.returned >= 1.5 ? 'after-hint' : 'self'}); tea.guided = false;
    } else dt *= 0.35;
  }
  const s2 = lesson2(g);
  if ((g.tut && g.tut.day === 1 && g.tut.step === 'dodge') || s2 === 'peek' || s2 === 'dodged' || s2 === 'boss') dt *= C.TUT_SLOW;
  g.t += L2_CLOCK[s2] && (g.hands !== 'phone' || g.peek) ? 0 : dt;
  if (s2 === 'carry' && g.holding && !g.peek) g.tut.held += dt;
  if (g.hands === 'phone' && !g.peek) {
    g.phoneT = (g.phoneT || 0) + dt;   // 拿着手机的总秒数（调试面板算平均点击速度用）
    if (g.act.perSec) g.moyu += g.act.perSec * dt;   // 刷视频：拿着手机看就自动涨，点屏幕再额外加
    if (g.act.input === 'hold' && g.holding) {
      g.round += dt;
      if (g.round >= g.act.roundTime - 1e-6) {   // 打满一局：立刻到账，接着打下一局
        g.round = Math.max(0, g.round - g.act.roundTime); g.rounds++; g.contentIndex++;
        g.moyu += g.act.roundGain;
        gain(g, g.act.roundGain, true);
      }
    }
    // 休息了多少分钟（结算、分享用）：只算真在刷、真在打的时间，拿着手机发呆不算
    const busy = g.act.input === 'hold' ? g.holding : true;   // 刷视频现在拿着就涨，拿着就算
    if (busy) g.moyuSeconds += dt;
  }
  for (const w of g.walkers) {
    if ((tea?.active && w.kind !== 'cleaner') || holds(g, w)) continue;
    const quick = w.kind === 'boss' && w.phase === 'inspect' && g.tut && g.tut.day === 1 && g.tut.step === 'inspect';
    updateWalker(g, w, quick ? dt * C.TUT_INSPECT : dt);
    if (g.state !== 'play') return;
  }
  if (!tea?.active) updateJuan(g, dt);
  updateDark(g, dt);
  if (g.state !== 'play') return;
  trackTrips(g, dt);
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
  if (g.hands === 'phone') {
    g.hands = 'toKeyboard'; g.handsDur = g.handsT = g.act.retract;
    g.lastToKeyboardStart = g.t;
    g.events.push({ type: 'work' });
    breakRound(g);
    // 被保洁阿姨吓到了
    const c = g.cleaner;
    if (c && c.node === 3 && g.boss.node <= 1 && !(g.hr && g.hr.node >= 3) && !lesson2(g)) {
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
  if (g.peek !== dir) { g.stats.peeks++; g.events.push({ type: 'peek' }); }
  g.peek = dir; g.peekT = 0; g.peekUp = false;
  breakRound(g);
}
// 教学里看到人以后：画面一直留着，等玩家点「切回工作」，松手不会退回去
function lookHeld(g) { return !!g.tut && g.frozen && (g.tut.step === 'switch' || g.tut.step === 'boss-seen'); }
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
  g.moyu += g.act.perTap;
  g.taps = g.taps.filter(x => g.t - x < 1); g.taps.push(g.t);
  gain(g, g.act.perTap);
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
  shows, returnStep, lesson2, shadowLevel, reflectLevel, isDark, darkLeft, daySeconds, stars, handsSafe, tapsPerSecond,
};
