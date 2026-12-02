// 带薪摸鱼 原型 —— 游戏逻辑
// 只管规则和状态，不碰绘图和输入，方便以后整体搬到 Cocos。
(function () {
  const C = MY.CONFIG;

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
      urgent: false, tripUrgent: false, pendingUrgent: false,
    };
  }

  function create(levelIndex, opts) {
    opts = opts || {};
    const lv = MY.LEVELS[levelIndex];
    const actId = opts.activity && lv.activities.indexOf(opts.activity) >= 0 ? opts.activity : lv.activities[0];
    const seed = opts.seed != null ? opts.seed : (Date.now() ^ (levelIndex * 7919));
    const g = {
      levelIndex, lv, act: MY.ACTIVITIES[actId], seed, rand: mulberry32(seed),
      t: 0,                 // 游戏时间（秒），冻结时不走
      state: 'play',        // play | caught | done
      result: null,         // win | lazy
      frozen: false,        // 教学暂停：世界不动，但玩家可以操作
      moyu: 0, moyuSeconds: 0,
      hands: 'phone',       // phone | toKeyboard | keyboard | toPhone
      handsT: 0, handsDur: 0,
      peek: null,           // null | front | side
      lastInput: -99, contentIndex: 0, page: 1,
      holding: false,       // 打小游戏：是否按住了手机屏幕
      walkers: [], boss: null, cleaner: null, juan: null, hr: null,
      traffic: 0,           // IT 流量值 0–100（周五起）
      cutscene: null,       // 过场画面 { kind, t }：这段时间世界暂停
      tut: null, tutEnabled: !!opts.tutorial, hint: null,
      events: [], toasts: [],
      falseAlarmT: 0,
      lastToKeyboardStart: -99,
      reviveUsed: false,
      caught: null,
      stats: { closeCalls: 0, falseAlarms: 0, inputs: 0, peeks: 0, itCalls: 0, reports: 0 },
    };
    g.boss = makeWalker('boss', lv.boss);
    g.walkers.push(g.boss);
    if (lv.cleaner) { g.cleaner = makeWalker('cleaner', lv.cleaner); g.walkers.push(g.cleaner); }
    // HR 和老板一样走 4 站：0 门外 · 1 后门口 · 2 过道中间 · 3 你身后不远 · 4 站在你身后检查
    if (lv.hr) { g.hr = makeWalker('hr', lv.hr); g.walkers.push(g.hr); }
    if (lv.juan) g.juan = { cfg: lv.juan, s: 0, state: 'seat', t: 0 }; // seat | report | away
    if (g.tutEnabled) {
      const first = { 1: 'wait-boss', 2: 'wait-cleaner', 3: 'wait-juan', 4: 'wait-hr', 5: 'wait-wifi' }[lv.day];
      if (first) g.tut = { day: lv.day, step: first };
    }
    return g;
  }

  // ---------- 角色移动 ----------
  function stepTime(g, w, node) {
    let t = w.cfg.step * (w.urgent ? 0.5 : 1) + (g.rand() * 2 - 1) * C.STEP_JITTER;
    if (node === 3) {
      // 公平底线。被卷王叫出来的那一趟走得急，底线更短（玩家已经被卷王起身预警过）
      if (w.kind === 'boss') t = Math.max(t, w.urgent ? C.URGENT_NEAR_MIN : w.cfg.nearMin);
      if (w.kind === 'hr') t = Math.max(t, w.cfg.nearMin);
      if (w.kind === 'cleaner') t = Math.max(t, w.cfg.mop);    // 阿姨在近处拖地
    }
    return Math.max(0.3, t);
  }
  function returnStep(w) { return w.cfg.step * C.RETURN_STEP_MULT; }
  function inspects(w) { return w.kind === 'boss' || w.kind === 'hr'; }

  // 周五 15:00–16:00 老板开会，不出门（被叫也要等散会）
  function inMeeting(g) {
    const m = g.lv.boss.meeting;
    return !!(m && g.t >= m[0] && g.t < m[1]);
  }

  function updateWalker(g, w, dt) {
    if (w.phase === 'inspect' && !(g.hands === 'keyboard')) { catchPlayer(g, w.kind); return; }
    w.wait -= dt;
    if (w.wait > 0) return;

    switch (w.phase) {
      case 'home':
        if (w.kind === 'boss' && inMeeting(g)) {
          w.wait = w.cfg.meeting[1] - g.t + 2 + g.rand() * 3;
          break;
        }
        if (w.pendingUrgent) { w.urgent = true; w.pendingUrgent = false; }
        w.tripUrgent = w.urgent;
        w.phase = 'out'; w.node = 1;
        w.wait = stepTime(g, w, 1);
        break;

      case 'out':
        // 假动作：走到一半直接回去
        if (w.kind === 'boss' && (w.node === 2 || w.node === 3) && !w.urgent && g.rand() < (w.cfg.fake || 0)) {
          w.phase = 'return'; w.wait = returnStep(w);
          break;
        }
        if (w.node < 3) {
          w.node += 1;
          w.wait = stepTime(g, w, w.node);
          // HR 从身后来，不震动（她唯一的预兆是手机屏幕上的反光）
          if (w.node === 3 && w.kind !== 'hr') g.events.push({ type: 'near', who: w.kind });
        } else if (inspects(w)) {
          w.node = 4; w.phase = 'inspect';
          w.wait = w.urgent ? C.URGENT_INSPECT_TIME : C.INSPECT_TIME;
          arrives(g, w);
        } else {
          w.phase = 'return'; w.wait = returnStep(w);
        }
        break;

      case 'inspect':
        w.phase = 'return'; w.node = 3; w.wait = returnStep(w);
        toast(g, w.kind === 'hr' ? 'HR 微笑着走了' : '老板满意地走了');
        break;

      case 'return':
        w.node -= 1;
        if (w.node <= 0) {
          const wasUrgent = w.tripUrgent;
          w.node = 0; w.phase = 'home';
          w.urgent = false; w.tripUrgent = false;
          w.wait = w.pendingUrgent ? 0.8 : randRange(g, w.cfg.interval) * (w.watchMult || 1);
          // 卷王告状引发的那一趟结束后，卷王回座位
          if (w.kind === 'boss' && wasUrgent && g.juan && g.juan.state === 'away') {
            g.juan.state = 'seat'; g.juan.s = 0;
          }
        } else {
          w.wait = returnStep(w);
        }
        break;
    }
  }

  function arrives(g, w) {
    if (g.hands !== 'keyboard') { catchPlayer(g, w.kind); return; }
    const settledAt = g.lastToKeyboardStart + g.act.retract;
    if (g.t - settledAt < C.CLOSE_CALL_WINDOW) {
      g.stats.closeCalls++;
      toast(g, '好险！');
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
      juan: g.juan ? { state: g.juan.state, t: g.juan.t, walk: g.juan.cfg.walk, s: g.juan.s } : null,
    };
  }

  // ---------- 卷王 ----------
  function juanNode(j) {
    if (!j || j.state !== 'report') return null;
    const f = j.t / j.cfg.walk;
    return f < 1 / 3 ? 'near' : f < 2 / 3 ? 'far' : 'door';
  }

  function summonBoss(g) {
    const b = g.boss;
    toast(g, inMeeting(g) ? '老板散会就过来！' : '老板气冲冲地出来了！', 2.2);
    // 被告过状，老板今天剩下的时间都盯着你：出门间隔变短
    b.watchMult = C.WATCH_INTERVAL_MULT;
    if (b.phase === 'home') { b.pendingUrgent = true; b.wait = 0; }
    else if (b.phase === 'out') { b.urgent = true; b.tripUrgent = true; }
    else { b.pendingUrgent = true; }
  }

  function updateJuan(g, dt) {
    const j = g.juan;
    if (!j) return;
    if (j.state === 'seat') {
      if (g.hands === 'keyboard') j.s -= j.cfg.down * dt;
      else j.s += j.cfg.up * g.act.suspicionMult * dt;
      j.s = Math.max(0, Math.min(100, j.s));
      if (j.s >= 100) {
        j.state = 'report'; j.t = 0; g.stats.reports++;
        g.events.push({ type: 'near', who: 'juan' });
        toast(g, '卷王起身去找老板了！', 2.2);
      }
    } else if (j.state === 'report') {
      j.t += dt;
      if (j.t >= j.cfg.walk) { j.state = 'away'; summonBoss(g); }
    }
  }

  // ---------- IT 流量（周五起） ----------
  function usingPhone(g) {
    if (g.hands !== 'phone' || g.peek) return false;
    return g.act.input === 'hold' ? g.holding : true;
  }
  function updateIT(g, dt) {
    if (!g.lv.it) return;
    if (usingPhone(g)) g.traffic += g.act.traffic * dt;
    else g.traffic -= g.lv.it.down * dt;
    g.traffic = Math.max(0, Math.min(100, g.traffic));
    if (g.traffic >= 100) {
      g.traffic = 0;
      g.stats.itCalls++;
      g.cutscene = { kind: 'it', t: C.IT_CUTSCENE };
      g.holding = false;
      summonBoss(g);
    }
  }

  // ---------- 周边预兆 ----------
  // 每多一个人，影子更深一层：老板没法躲在阿姨的影子后面溜过来
  function shadowLevel(g) {
    let s = 0;
    for (const w of g.walkers) {
      if (w.kind === 'hr') continue;   // HR 在身后，不会在桌上投影
      if (w.node === 3) s += C.NEAR_SHADOW;
      if (w.node === 4) s += C.DESK_SHADOW;
    }
    if (juanNode(g.juan) === 'near') s += C.NEAR_SHADOW;
    return Math.min(C.MAX_SHADOW, s);
  }
  // HR 走到身后时，手机屏幕上的反光人影（只在看手机时看得到）
  function reflectLevel(g) {
    const h = g.hr;
    if (!h) return 0;
    return h.node === 4 ? C.REFLECT_DESK : h.node === 3 ? C.REFLECT_NEAR : 0;
  }
  function coughing(g) { return !!(g.juan && g.juan.state === 'seat' && g.juan.s >= C.COUGH_AT); }
  function wifiLevel(g) {
    if (!g.lv.it) return -1;
    return g.traffic >= C.WIFI_DANGER ? 2 : g.traffic >= C.WIFI_WARN ? 1 : 0;
  }

  // ---------- 教学 ----------
  function updateTutorial(g) {
    g.hint = null;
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
          else g.hint = { text: '老板办公室的门开了！\n按住「看前方」', target: 'front' };
          break;
        case '1:switch':
          if (handsSafe(g)) { tu.step = 'inspect'; g.frozen = false; }
          else if (g.peek !== 'front') tu.step = 'peek';
          else g.hint = { text: '老板要出来了！手指别松开，\n滑到「切回工作」再松手', target: 'toggle' };
          break;
        case '1:inspect':
          if (g.boss.phase === 'home') tu.step = 'resume';
          else if (g.hands === 'keyboard') g.hint = { text: '在工作就安全。等老板检查完离开…', target: null };
          break;
        case '1:resume':
          if (g.hands === 'phone' || g.hands === 'toPhone') g.tut = null;
          else g.hint = { text: '老板走了，点「继续摸鱼」', target: 'toggle' };
          break;

        // 周二：保洁阿姨（假警报）
        case '2:wait-cleaner':
          if (g.cleaner.phase === 'out' && g.cleaner.node === 3 && g.boss.node <= 1) { tu.step = 'peek'; g.frozen = true; }
          break;
        case '2:peek':
          if (handsSafe(g)) { g.tut = null; g.frozen = false; }
          else if (g.peek === 'front') tu.step = 'release';
          else g.hint = { text: '屏幕上方有人影！\n先按住「看前方」，看看是谁', target: 'front' };
          break;
        case '2:release':
          if (handsSafe(g) || !g.peek) { g.tut = null; g.frozen = false; }
          else g.hint = { text: '是保洁阿姨，她不会走过来。\n松开手指，继续摸鱼', target: null };
          break;

        // 周三：卷王
        case '3:wait-juan':
          if (g.juan.state === 'seat' && g.juan.s >= C.SIDE_LOOK_AT && g.boss.phase === 'home') { tu.step = 'peek'; g.frozen = true; }
          break;
        case '3:peek':
          if (g.peek === 'side') tu.step = 'explain';
          else if (handsSafe(g)) { g.tut = null; g.frozen = false; }
          else g.hint = { text: '卷王好像在盯着你…\n按住「看旁边」', target: 'side' };
          break;
        case '3:explain':
          if (!g.peek || handsSafe(g)) {
            g.tut = null; g.frozen = false;
            toast(g, '切回工作演一会儿，怀疑就会下降', 3);
          } else g.hint = { text: '他的怀疑满了就会去找老板告状。\n切回工作演一会儿，怀疑就会下降', target: null };
          break;

        // 周四：HR 从身后来
        case '4:wait-hr':
          if (g.hr.phase === 'out' && g.hr.node === 3 && g.boss.phase === 'home') { tu.step = 'peek'; g.frozen = true; }
          break;
        case '4:peek':
          if (handsSafe(g)) { tu.step = 'wait'; g.frozen = false; }
          else if (g.peek === 'back') tu.step = 'switch';
          else g.hint = { text: '手机屏幕上有个反光的人影！\n按住「看身后」', target: 'back' };
          break;
        case '4:switch':
          if (handsSafe(g)) { tu.step = 'wait'; g.frozen = false; }
          else if (g.peek !== 'back') tu.step = 'peek';
          else g.hint = { text: '是 HR，她要走到你身后检查！\n手指滑到「切回工作」再松手', target: 'toggle' };
          break;
        case '4:wait':
          if (g.hr.phase === 'home') g.tut = null;
          else if (g.hands === 'keyboard') g.hint = { text: '她只会留下反光，不会有影子。\n等她检查完离开…', target: null };
          break;

        // 周五：IT 流量
        case '5:wait-wifi':
          if (g.traffic >= C.WIFI_WARN && g.boss.phase === 'home') { tu.step = 'act'; g.frozen = true; }
          break;
        case '5:act':
          if (handsSafe(g)) { g.tut = null; g.frozen = false; toast(g, '不摸鱼的时候，流量会慢慢降下来', 3); }
          else g.hint = { text: '右上角的 Wi-Fi 变黄了：流量太大，IT 快发现了！\n先切回工作，流量会慢慢降下来', target: 'toggle' };
          break;
      }
    }
    // 通用：第一次操作手机的提示
    if (!g.hint && !g.frozen && g.stats.inputs === 0 && g.hands === 'phone' && !g.peek) {
      g.hint = { text: g.act.hint, target: 'phone' };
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
    if (g.cutscene) {
      g.cutscene.t -= dt;
      if (g.cutscene.t <= 0) g.cutscene = null;
      return;
    }
    if (g.frozen) return;

    g.t += dt;
    if (g.hands === 'phone' && !g.peek) {
      let rate;
      if (g.act.input === 'hold') rate = g.holding ? g.act.freshRate : g.act.staleRate;
      else rate = (g.t - g.lastInput) < g.act.freshTime ? g.act.freshRate : g.act.staleRate;
      g.moyu += rate * dt;
      g.moyuSeconds += dt;
    }
    for (const w of g.walkers) {
      updateWalker(g, w, dt);
      if (g.state !== 'play') return;
    }
    updateJuan(g, dt);
    updateIT(g, dt);
    if (g.t >= C.DAY_SECONDS) finish(g);
  }

  function finish(g) {
    g.t = C.DAY_SECONDS;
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
      g.holding = false;
      // 被保洁阿姨吓到了
      const c = g.cleaner;
      if (c && c.node === 3 && g.boss.node <= 1 && !juanNode(g.juan) && !(g.hr && g.hr.node >= 3)) {
        g.falseAlarmT = 1.8; g.stats.falseAlarms++;
      }
    } else if (g.hands === 'keyboard') {
      g.hands = 'toPhone'; g.handsDur = g.handsT = C.TO_PHONE_TIME;
    }
  }

  function startPeek(g, dir) {
    if (g.state !== 'play' || g.lv.peeks.indexOf(dir) < 0) return;
    if (g.peek !== dir) g.stats.peeks++;
    g.peek = dir;
    g.holding = false;
  }
  function endPeek(g, dir) {
    if (!dir || g.peek === dir) g.peek = null;
  }

  // kind：swipe（上滑）| tap（点击）| holdStart / holdEnd（按住 / 松开，打小游戏用）
  function phoneInput(g, kind) {
    if (kind === 'holdEnd') { g.holding = false; return true; }
    if (g.state !== 'play' || g.hands !== 'phone' || g.peek) return false;
    if (g.act.input === 'hold') {
      if (kind !== 'holdStart') return false;
      g.holding = true;
      g.lastInput = g.t;
      g.stats.inputs++;
      g.contentIndex++;
      return true;
    }
    const ok = g.act.input === 'swipe' ? kind === 'swipe' : (kind === 'tap' || kind === 'swipe');
    if (!ok) return false;
    g.lastInput = g.t;
    g.stats.inputs++;
    if (g.act.id === 'video') g.contentIndex++;
    else g.page++;
    return true;
  }

  function revive(g) {
    if (g.state !== 'caught' || g.reviveUsed) return false;
    g.reviveUsed = true;
    const by = g.caught && g.caught.by;
    g.state = 'play'; g.caught = null;
    g.hands = 'keyboard'; g.handsT = 0; g.holding = false;
    // 抓你的那个人（老板或 HR）转身离开
    const w = g.walkers.find(x => x.kind === by) || g.boss;
    w.phase = 'return'; w.node = 3; w.wait = returnStep(w);
    toast(g, w.kind === 'hr' ? '"我刚在查资料。" HR 意味深长地走了' : '"我刚在查资料。" 老板将信将疑地走了', 2.4);
    return true;
  }

  MY.Game = {
    create, update, toggleHands, startPeek, endPeek, phoneInput, revive,
    shadowLevel, reflectLevel, coughing, wifiLevel, inMeeting, juanNode, stars, handsSafe,
  };
})();
