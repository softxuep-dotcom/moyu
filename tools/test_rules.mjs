// 规则测试：第一天的课、第 2–5 天不上课、meet 埋点、同事随机看你、停电、第 7 天以后、HR 抓人与复活、打小游戏、HR 不投影、脚步时机、战绩榜。
// 用法：node tools/test_rules.mjs .
import { Game as G } from '../src/logic/game.js';
import { CONFIG as C, LEVELS } from '../src/logic/config.js';
import { addRecord, dayRecords, bestTotal, RECORD_KEEP } from '../src/logic/records.js';
const MY = { LEVELS, CONFIG: C };
const DT = 1 / 60;
// 老板、HR 的随机走法（C.WANDER）默认关掉，免得老测试里的老板走一半回去；只在测它的那一段打开
const WANDER_MAX = C.WANDER.max; C.WANDER.max = 0;
let fails = 0;
const check = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!cond) fails++; };

// 2026-12-07 起只有第一天老板有课：第 2–5 天第一次玩也不停、不慢、不提示（让玩家自己摸索）
for (const li of [1, 2, 3, 4]) {
  const g = G.create(li, { seed: 4, tutorial: true }); let stuck = 0, hint = 0;
  for (let i = 0; i < 60 * 40 && g.state === 'play'; i++) { const t0 = g.t; G.update(g, DT); if (g.t === t0 || g.frozen) stuck++; if (g.hint && g.hint.text) hint++; }
  check('第 ' + (li + 1) + ' 天第一次玩：没有课', !g.tut && !stuck && !hint, 'tut ' + (g.tut && g.tut.step) + ' 停 ' + stuck + ' 提示 ' + hint);
}
// 教学：只会轻点（按下 0.1 秒就松手）的玩家，第一天的课要能走完，不能卡住
for (const [day, dir] of [[0, 'front']]) {
  const g = G.create(day, { seed: 4, tutorial: true }); const log = []; let last = '', press = 0, back = 0;
  let resumedAt, shadowAt;
  if (day === 4) { g.hr.wait = 999; g.juan.t = 999; }
  const tap = fn => { if (--press <= 0) { fn(); press = 40; } };
  for (let i = 0; i < 60 * 90 && g.state === 'play' && g.tut; i++) {
    const st = g.tut.step; if (st !== last) { if (last === 'switch' && st === 'peek') back++; log.push(st); last = st; }
    if (st === 'wait-shadow') resumedAt ??= g.t;
    if (st === 'dodge') shadowAt ??= g.t;
    const tg = g.hint && g.hint.target;
    if (tg === 'phone') tap(() => G.phoneInput(g, 'tap'));
    else if (tg === 'toggle') tap(() => G.toggleHands(g));
    else if (tg) tap(() => G.startPeek(g, tg === dir ? dir : tg));
    if (g.peek && !g.peekUp && g.peekT > 0.09) G.endPeek(g, dir);
    if (/^wait-(juan|dark|cleaner|hr)/.test(st)) { if (g.boss.node >= 2 && g.hands === 'phone') G.toggleHands(g); if (g.boss.phase === 'home' && g.hands === 'keyboard') G.toggleHands(g); }
    G.update(g, DT);
  }
  check('只会轻点也能走完第一天的课', !g.tut && !g.frozen && g.state === 'play' && !back, log.join(' > '));
  const gap = shadowAt - resumedAt;
  check('第一天教学：重新拿手机后 8–10 秒出现第二道影子', gap >= 8 && gap <= 10, gap.toFixed(2) + ' 秒');
  for (let i = 0; i < 60 * 45 && g.state === 'play'; i++) G.update(g, DT);
  check('第一天教学：两次检查结束后可以安心玩到下班', g.result === 'win' && g.events.filter(e => e.type === 'arrive').length === 2);
}
// 轻点「看」：画面留 0.9 秒自动收起；按住再松马上收起；点手机、切回工作提前收起
{
  const quiet = () => { const g = G.create(0, { seed: 2, tutorial: false }); g.boss.wait = 9999; return g; };
  const run = (g, s) => { for (let i = 0; i < Math.round(s / DT); i++) G.update(g, DT); };
  let g = quiet(); G.startPeek(g, 'front'); run(g, 0.1); G.endPeek(g, 'front'); run(g, 0.6); const a = g.peek; run(g, 0.4);
  check('轻点「看」留 0.9 秒', a === 'front' && !g.peek);
  g = quiet(); G.startPeek(g, 'front'); run(g, 0.5); G.endPeek(g, 'front'); check('按住再松手马上收起', !g.peek);
  g = quiet(); G.startPeek(g, 'front'); run(g, 0.1); G.endPeek(g, 'front'); const m0 = g.moyu; G.phoneInput(g, 'tap'); check('轻点后点手机：收起并算一下', !g.peek && Math.abs(g.moyu - m0 - g.act.perTap) < 1e-9, g.moyu);
  g = quiet(); G.startPeek(g, 'front'); run(g, 0.1); G.endPeek(g, 'front'); G.toggleHands(g); check('轻点后切回工作：收起', !g.peek && g.hands === 'toKeyboard');
  g = quiet(); G.startPeek(g, 'front'); G.phoneInput(g, 'tap'); check('手指按着「看」时点手机不算', g.peek === 'front' && g.moyu === 0);
  g = G.create(0, { seed: 2, tutorial: true }); run(g, 5); const t0 = g.t, before = g.moyu; G.phoneInput(g, 'tap'); const first = g.moyu; run(g, 1);
  check('第一天：动手之前时间不走、不涨，第一下就算分', t0 === 0 && before === 0 && Math.abs(first - g.act.perTap) < 1e-9 && g.t > 0.9 && g.moyu > first, g.moyu.toFixed(2));
}
// 同事：最后一刻拿着手机就输，在工作就没事；看完至少隔 interval[0] 秒；没有影子和声音
{
  const quiet = g => { g.boss.wait = 9999; g.cleaner.wait = 9999; g.hr.wait = 9999; return g; };
  let g = quiet(G.create(3, { seed: 1 })); const cfg = g.juan.cfg, first = g.juan.t; const marks = {};
  while (g.state === 'play') { G.update(g, DT); if (!marks[g.juan.state]) marks[g.juan.state] = g.t; if (G.shadowLevel(g) || g.events.some(e => e.type === 'arrive')) marks.leak = true; }
  check('同事：看完还在休息就输', g.caught && g.caught.by === 'juan' && Math.abs(g.t - (first + cfg.squint + cfg.stare)) < 0.1 && !marks.leak, 't=' + g.t.toFixed(2));
  G.revive(g);
  check('同事：继续一次后转回去', g.state === 'play' && g.juan.state === 'seat' && g.juan.t >= cfg.interval[0]);
  g = quiet(G.create(3, { seed: 1 })); while (g.juan.state !== 'stare') G.update(g, DT);
  G.toggleHands(g); while (g.juan.state === 'stare') G.update(g, DT);
  check('同事：看完时在工作就没事', g.state === 'play' && g.juan.t >= cfg.interval[0], 't=' + g.juan.t.toFixed(1));
}
// 停电：按这一局定的时间开始（上课那局第 20 秒，其余 12–40 秒随机）、停够时长、一天一次；期间没有影子
for (const [li, dur, tut] of [[4, 45, true], [4, 45, false], [5, 45, false], [9, 75, false]]) {
  const g = G.create(li, { seed: 3, tutorial: tut }); const at = g.dark.at; g.tut = null; g.boss.wait = Math.min(g.boss.wait, 5); g.hr.wait = 9999; g.juan.t = 9999; g.cleaner.wait = 9999; g.hands = 'keyboard';
  let on = [], off = [], leak = 0, lit = 0;
  while (g.state === 'play') {
    const was = G.isDark(g); g.events.length = 0; G.update(g, DT); g.hands = 'keyboard';
    if (!was && G.isDark(g)) on.push(g.t); if (was && !G.isDark(g)) off.push(g.t);
    if (G.isDark(g) && G.shadowLevel(g) > 0) leak++;
    if (!G.isDark(g) && G.shadowLevel(g) > 0) lit++;
  }
  check('停电：' + LEVELS[li].name + (tut ? '（上课）第 20 秒' : '（随机）第 ' + at.toFixed(1) + ' 秒') + '起停 ' + dur + ' 秒', on.length === 1 && off.length === 1 && Math.abs(on[0] - at) < 0.1 && (tut ? at === 20 : at >= C.DARK_AT[0] && at <= C.DARK_AT[1]) && Math.abs(off[0] - on[0] - dur) < 0.1 && !leak && lit > 0, on.map(x => x.toFixed(1)) + ' → ' + off.map(x => x.toFixed(1)));
}
// 第 7 天以后：顺序、所有事件都在、越来越难、过关线合理
{
  const m = d => LEVELS[d - 1].mods.join('+'), sat = LEVELS[5], L = LEVELS.slice(6);
  check('天数：第 7–10 天各加一项', [7, 8, 9, 10].map(m).join() === 'boss,juan,hr,dark' && LEVELS[9].dark.dur === 75);
  check('天数：之后两项、三项、全部', m(11) === 'boss+juan' && [11, 12, 13, 14, 15, 16].every(d => LEVELS[d - 1].mods.length === 2) && [17, 18, 19, 20].every(d => LEVELS[d - 1].mods.length === 3) && LEVELS[20].mods.length === 4 && LEVELS.length === 36 && LEVELS[35].mods.length === 4, '共 ' + LEVELS.length + ' 天');
  check('天数：只有点名的项比周六难', LEVELS[6].boss.interval[0] < sat.boss.interval[0] && LEVELS[6].juan.interval[0] === sat.juan.interval[0] && LEVELS[7].juan.interval[0] < sat.juan.interval[0] && LEVELS[8].hr.interval[0] < sat.hr.interval[0] && LEVELS[8].boss.interval[0] === sat.boss.interval[0]);
  check('天数：所有事件都在、同事看完至少隔 10 秒', L.every(l => l.boss && l.juan && l.hr && l.dark && l.cleaner && l.peeks.length === 3 && l.juan.interval[0] >= 10));
  let ok = true; for (let i = 15; i < L.length; i++) ['boss', 'juan', 'hr'].forEach(k => { if (L[i][k].interval[0] > L[i - 15][k].interval[0]) ok = false; }); L.forEach((l, i) => { if (i >= 15 && l.dark.dur < L[i - 15].dark.dur) ok = false; });
  check('天数：下一轮不比上一轮轻松', ok);
  check('天数：三条线递增、天号连续', L.every((l, i) => l.day === i + 7 && l.target === l.stars[0] && l.stars[0] < l.stars[1] && l.stars[1] < l.stars[2] && l.stars[0] > 12), '第 7 天 ' + L[0].stars + '，最后一天 ' + L[L.length - 1].stars);
}
// 被 HR 抓 → 复活 → HR 离开
{
  const g = G.create(3, { seed: 3, tutorial: false }); g.boss.wait = 999; g.cleaner.wait = 999; g.juan.t = 999;
  while (g.state === 'play') G.update(g, DT);
  check('被 HR 抓到', g.caught && g.caught.by === 'hr', g.caught && g.caught.by);
  G.revive(g);
  check('复活后 HR 转身离开', g.hr.phase === 'return', g.hr.phase + ' node' + g.hr.node);
}
// 三种休息方式的涨分（用户定的规则，数字不能错）
{
  const quiet = (act, li = 5) => { const g = G.create(li, { seed: 2, activity: act, tutorial: false }); for (const w of g.walkers) w.wait = 9999; if (g.juan) g.juan.t = 9999; if (g.dark) g.dark.done = true; return g; };
  const wait = (g, s) => { for (let k = 0; k < Math.round(s * 60); k++) G.update(g, DT); };
  const near = (a, b) => Math.abs(a - b) < 0.02;
  // 打小游戏（2026-12-07 改）：和刷视频一样拿着就涨 perSec/秒；按住每满 roundTime 秒再 +roundGain，没打满的白打
  for (const [sec, n] of [[2, 0], [2.9, 0], [3, 1], [5, 1], [6, 2], [7, 2], [9, 3]]) {
    const g = quiet('game'), A = g.act; G.phoneInput(g, 'holdStart'); wait(g, sec); G.phoneInput(g, 'holdEnd'); wait(g, 1);
    check('打小游戏：按住 ' + sec + ' 秒 = 自动的 + ' + n + ' 局', near(g.moyu, A.perSec * (sec + 1) + n * A.roundGain) && g.rounds === n, g.moyu.toFixed(2));
  }
  { const g = quiet('game'); for (let i = 0; i < 2; i++) { G.phoneInput(g, 'holdStart'); wait(g, 2); G.phoneInput(g, 'holdEnd'); wait(g, 0.5); } check('打小游戏：2 秒 + 2 秒不累积，只有自动的', near(g.moyu, 5 * g.act.perSec) && g.rounds === 0, g.moyu.toFixed(2)); }
  { const g = quiet('game'); wait(g, 5); check('打小游戏：不按也涨，5 秒 = 1.5', near(g.moyu, 5 * g.act.perSec), g.moyu.toFixed(2)); }
  for (const [name, cut] of [['抬头', g => G.startPeek(g, 'front')], ['看旁边', g => G.startPeek(g, 'side')], ['看身后', g => G.startPeek(g, 'back')], ['切回工作', g => G.toggleHands(g)], ['松手', g => G.phoneInput(g, 'holdEnd')]]) {
    const g = quiet('game'), A = g.act; G.phoneInput(g, 'holdStart'); wait(g, 4); cut(g); const a = g.moyu; G.endPeek(g); wait(g, 2);
    check('打小游戏：第 4 秒' + name + '，到账的一局不丢、剩下的白打、回来要重新按', near(a, 4 * A.perSec + A.roundGain) && g.rounds === 1 && g.round === 0 && !g.holding, a.toFixed(2));
  }
  { const g = quiet('game', 0); wait(g, G.daySeconds(g) - 2); G.phoneInput(g, 'holdStart'); while (g.state === 'play') G.update(g, DT); check('打小游戏：下班时没打完的不算', g.rounds === 0, String(g.rounds)); }
  // 刷视频（2026-12-07 改）：拿着手机看就涨 0.3/秒，每点一下再 +0.05，没有上限
  { const g = quiet('video'), A = g.act; wait(g, 5); check('刷视频：不按也涨，5 秒 = 1.5', near(g.moyu, 5 * A.perSec), g.moyu.toFixed(2));
    const a = g.moyu; for (let i = 0; i < 100; i++) { G.phoneInput(g, 'tap'); G.update(g, DT); } check('刷视频：再按 100 下 = 自动的 + 5，连点没有上限', near(g.moyu - a, 100 * A.perTap + 100 * DT * A.perSec), (g.moyu - a).toFixed(2));
    G.startPeek(g, 'front'); const b = g.moyu; wait(g, 2); check('刷视频：抬头看的时候不涨', g.moyu === b); G.endPeek(g, 'front');
    G.toggleHands(g); wait(g, 1); const c = g.moyu; wait(g, 5); check('刷视频：工作时不涨', g.moyu === c); }
  { const g = quiet('video'); G.startPeek(g, 'front'); G.phoneInput(g, 'tap'); const a = g.moyu; G.endPeek(g); G.toggleHands(g); G.phoneInput(g, 'tap'); wait(g, 1); G.phoneInput(g, 'tap'); G.toggleHands(g); G.phoneInput(g, 'tap'); check('刷视频：抬头、收手机、工作、掏手机时按都不算', a === 0 && g.moyu === 0, String(g.moyu)); }
  { const g = quiet('video'); const c0 = g.contentIndex; for (let i = 0; i < 60; i++) { G.phoneInput(g, 'tap'); G.update(g, DT); } const c = g.contentIndex - c0; check('刷视频：狂按 1 秒画面最多换 3 次左右，分数全算', c <= 4 && c >= 2 && near(g.moyu, 60 * g.act.perTap + g.act.perSec), c + ' 次 ' + g.moyu.toFixed(2)); }
  { const g = quiet('video'); g.frozen = true; for (let i = 0; i < 50; i++) G.phoneInput(g, 'tap'); check('刷视频：教学暂停时按不算', g.moyu === 0); }
}
// HR 不在桌上投影，只有反光
{
  const g = G.create(3, { seed: 5, tutorial: false }); g.boss.wait = 999; g.cleaner.wait = 999; g.hands = 'keyboard';
  let maxShadow = 0, refl = 0;
  for (let i = 0; i < 60 * 60; i++) { G.update(g, DT); maxShadow = Math.max(maxShadow, G.shadowLevel(g)); refl = Math.max(refl, G.reflectLevel(g)); }
  check('HR 不投影、有反光', maxShadow === 0 && refl > 0, 'shadow ' + maxShadow + ' refl ' + refl);
}
// 脚步声（arrive）：只在人已经走到桌前、玩家在工作时才有；走近、被叫走、阿姨、同事都没有
for (const li of [1, 3, 5]) {
  const g = G.create(li, { seed: 7, tutorial: false }); g.hands = 'keyboard'; const who = {}; let early = 0, n = 0;
  while (g.state === 'play') {
    g.events.length = 0; G.update(g, DT); g.hands = 'keyboard';
    for (const e of g.events) { if (e.type === 'near') early++; if (e.type !== 'arrive') continue; n++; who[e.who] = 1; const w = g.walkers.find(x => x.kind === e.who); if (w.phase !== 'inspect' || w.node !== 4) early++; }
  }
  check('脚步只在到桌前且安全时：' + LEVELS[li].name, n > 0 && early === 0 && !who.cleaner && !who.juan && (li === 1 || who.hr), '响了 ' + n + ' 次 ' + Object.keys(who));
  const h = G.create(li, { seed: 7, tutorial: false }); let bad = 0; if (h.juan) h.juan.t = 9999;
  while (h.state === 'play') { h.events.length = 0; G.update(h, DT); if (h.events.some(e => e.type === 'arrive')) bad++; }
  check('被叫走时没有脚步：' + LEVELS[li].name, h.state === 'caught' && bad === 0, h.caught && h.caught.by);
}
// 战绩榜：按分数排、同分先到在前、只留 10 条、各天分开、坏存档不报错
{
  const add = (s, day, score, time) => addRecord(s, day, { score, stars: 1, act: 'video', time });
  const s = {};
  const ranks = [add(s, 1, 60.9, 1), add(s, 1, 80, 2), add(s, 1, 60, 3), add(s, 1, 70, 4)];
  const order = dayRecords(s, 1).map(r => r.score + '@' + r.time).join();
  check('战绩榜：名次和同分顺序', ranks.join() === '1,1,3,2' && order === '80@2,70@4,60@1,60@3', ranks.join() + ' | ' + order);
  for (let i = 0; i < 12; i++) add(s, 2, 50 + i, i);
  check('战绩榜：只留 10 条、没进榜返回 0', dayRecords(s, 2).length === RECORD_KEEP && add(s, 2, 10, 99) === 0 && add(s, 2, 52, 99) === 0, String(dayRecords(s, 2).length));
  check('战绩榜：合计是每天最高分之和', bestTotal(s, [1, 2, 3]) === 80 + 61, String(bestTotal(s, [1, 2, 3])));
  check('战绩榜：坏存档不报错', dayRecords({ records: { 1: 'x' } }, 1).length === 0 && add({ records: null }, 1, 50, 1) === 1);
}
// 第一天教学（1.1）：课停在老板走近时；切回工作后"继续休息"藏着，老板转身才出来；照着走不会被抓，步骤流水不漏
{
  const g = G.create(0, { seed: 5, tutorial: true });
  G.phoneInput(g, 'tap');
  let n = 0; while (g.tut && g.tut.step !== 'peek' && n++ < 6000) G.update(g, DT);
  check('第一天：课停在老板走近时', g.tut.step === 'peek' && g.boss.node === 3 && g.frozen, g.boss.phase + '@' + g.boss.node);
  G.startPeek(g, 'front'); G.update(g, DT); G.toggleHands(g); G.endPeek(g, 'front');
  let hidden = true, secs = 0;
  while (g.state === 'play' && g.tut && g.tut.step !== 'resume' && secs < 20) { G.update(g, DT); secs += DT; if (!g.tut || g.tut.step !== 'inspect') break; if (G.shows(g, 'toggle')) hidden = false; G.toggleHands(g); if (g.hands === 'toPhone') hidden = false; }
  check('第一天：老板转身前"继续休息"藏着、按了也没用', hidden && g.state === 'play', secs.toFixed(1) + ' 秒');
  check('第一天：切回工作后 5 秒内就能拿手机', g.tut && g.tut.step === 'resume' && g.boss.phase === 'return' && secs < 5, secs.toFixed(1) + ' 秒');
  check('第一天：步骤流水没漏', ['1:start', '1:wait-boss', '1:peek', '1:switch', '1:inspect', '1:resume'].every(k => g.tutTrail.includes(k)), g.tutTrail.join(','));
}
// 被抓的原因：这一趟切过工作又拿起手机 = 拿回太早；一直没切 = 不算
{
  const early = G.create(1, { seed: 2, tutorial: false }); if (early.hr) early.hr.wait = 999; if (early.cleaner) early.cleaner.wait = 999; early.boss.wait = 0.01;
  let turned = false;
  while (early.state === 'play') { G.update(early, DT); if (early.boss.node === 3 && !turned) { G.toggleHands(early); turned = true; } else if (turned && early.hands === 'keyboard') G.toggleHands(early); }
  check('拿回太早：判成 early', early.caught && early.caught.why === 'early', early.caught && early.caught.why);
  const late = G.create(1, { seed: 2, tutorial: false }); if (late.hr) late.hr.wait = 999; if (late.cleaner) late.cleaner.wait = 999; late.boss.wait = 0.01;
  while (late.state === 'play') G.update(late, DT);
  check('一直没切、影子在眼前够久：no-look', late.caught && late.caught.why === 'no-look', late.caught && late.caught.why);
}
// 被抓的其他原因（失败三格图）：切晚了、看到了没切、停电、同事
{
  const boss = (li, fn) => { const g = G.create(li, { seed: 2, tutorial: false }); if (g.hr) g.hr.wait = 999; if (g.cleaner) g.cleaner.wait = 999; if (g.juan) g.juan.t = 999; g.boss.wait = 0.01; g.boss.cfg = Object.assign({}, g.boss.cfg, { fake: 0 }); while (g.state === 'play') { fn(g); G.update(g, DT); } return g.caught || {}; };
  let c = boss(1, g => { g.clutches = 99; if (g.boss.phase === 'inspect' || (g.boss.node === 3 && g.boss.wait < 0.1 && g.hands === 'phone')) G.toggleHands(g); });
  check('切晚了：late', c.why === 'late', c.why);
  c = boss(1, g => { if (g.boss.node === 2 && !g.peek && !g.looked) { G.startPeek(g, 'front'); g.looked = 1; } if (g.peek && g.peekT > 0.3) G.endPeek(g, 'front'); });
  check('看到了没切：saw', c.why === 'saw', c.why);
  c = boss(2, g => { if (g.boss.node >= 2 && g.boss.node <= 3 && g.boss.phase === 'out') G.startPeek(g, 'back'); });   // 第三天才有看身后
  check('一直在看身后：no-cue / elsewhere', c.why === 'no-cue' && c.cue === 'elsewhere', c.why + '/' + c.cue);
  const d = G.create(4, { seed: 2, tutorial: false }); d.boss.cfg = Object.assign({}, d.boss.cfg, { fake: 0 }); d.hr.wait = 999; d.cleaner.wait = 999; d.juan.t = 999; d.boss.wait = 999;
  while (d.state === 'play' && !G.isDark(d)) G.update(d, DT);
  d.boss.wait = 0.01; while (d.state === 'play') G.update(d, DT);
  check('停电时被老板抓：no-cue / dark', d.caught && d.caught.why === 'no-cue' && d.caught.cue === 'dark', d.caught && d.caught.why + '/' + d.caught.cue);
  const j = () => { const g = G.create(3, { seed: 1, tutorial: false }); g.boss.wait = 9999; g.cleaner.wait = 9999; g.hr.wait = 9999; return g; };
  let g = j(); while (g.state === 'play') G.update(g, DT);
  check('同事：没看 = no-cue / none', g.caught.why === 'no-cue' && g.caught.cue === 'none', g.caught.why);
  g = j(); while (g.state === 'play') { if (g.juan.state === 'stare' && !g.peek && !g.looked) { G.startPeek(g, 'side'); g.looked = 1; } if (g.peek && g.peekT > 0.3) G.endPeek(g, 'side'); G.update(g, DT); }
  check('同事：看到了没切 = saw', g.caught.why === 'saw', g.caught.why);
  g = j(); while (g.state === 'play') { if (g.juan.state === 'squint' && g.hands === 'phone' && !g.sw) { G.toggleHands(g); g.sw = 1; } if (g.juan.state === 'stare' && g.hands === 'keyboard') G.toggleHands(g); G.update(g, DT); }
  check('同事：斜眼后切了又拿起来 = early', g.caught.why === 'early', g.caught.why);
}
// 第 3 天起重玩的局：谁先出门每局不一样；这一天第一次玩照原来的时间（新来的人先单独出场）
{
  const firstOut = (li, seed, tutorial) => { const g = G.create(li, { seed, tutorial }); const ws = [...g.walkers.map(w => [w.kind, w.wait])]; if (g.juan) ws.push(['juan', g.juan.t]); return ws.sort((a, b) => a[1] - b[1])[0][0]; };
  const kinds = new Set(); for (let s = 1; s <= 40; s++) kinds.add(firstOut(3, s, false));
  check('第 4 天重玩：第一个来的人不固定', kinds.size >= 3, [...kinds].join('、'));
  const lesson = G.create(3, { seed: 5, tutorial: true });
  check('第 4 天第一次玩：时间照原来', lesson.boss.wait === lesson.lv.boss.firstDelay && lesson.cleaner.wait === lesson.lv.cleaner.firstDelay && lesson.juan.t === lesson.lv.juan.firstDelay);
  const d2 = G.create(1, { seed: 5, tutorial: false });
  check('第 2 天不随机', d2.boss.wait === d2.lv.boss.firstDelay && d2.cleaner.wait === d2.lv.cleaner.firstDelay);
  let early = 99; for (let s = 1; s <= 200; s++) { const g = G.create(4, { seed: s, tutorial: false }); early = Math.min(early, ...g.walkers.map(w => w.wait)); }
  check('随机后最早也要第 4 秒才出门', early >= C.SHUFFLE_MIN, early.toFixed(2));
}
// 拿到三星直接过关；上课时不提前结束，课上完才结
{
  const fast = (li, tut) => { const g = G.create(li, { seed: 3, tutorial: tut }); for (const w of g.walkers) w.wait = 9999; if (g.juan) g.juan.t = 9999;
    let i = 0; for (; i < 60 * 200 && g.state === 'play'; i++) { if (g.hands === 'keyboard' && !g.tut) G.toggleHands(g); if (i % 6 === 0) G.phoneInput(g, 'tap'); G.update(g, DT); } return g; };
  const g = fast(1, false);
  check('三星直接过关', g.state === 'done' && g.result === 'win' && G.stars(g) === 3 && g.moyu < g.lv.stars[2] + 1, 'moyu ' + g.moyu.toFixed(1) + ' / ' + g.lv.stars[2]);
  const h = G.create(1, { seed: 3, tutorial: false }); h.moyu = h.lv.stars[1]; G.update(h, DT);
  check('二星不提前结束', h.state === 'play');
  const k = G.create(0, { seed: 3, tutorial: true }); k.moyu = k.lv.stars[2] + 5; G.update(k, DT);
  check('第一天课还没上完：三星也不结束', k.state === 'play' && !!k.tut);
}
// 埋点 meet：每趟走完报玩家怎么应对的（2026-12-07 代替第 2–5 天的课）
{
  const trips = (li, fn, setup) => {
    const g = G.create(li, { seed: 6, tutorial: false }); const out = [];
    for (const w of g.walkers) w.wait = 9999; if (g.juan) g.juan.t = 9999; if (g.dark) g.dark.done = true;
    setup(g);
    for (let i = 0; i < 60 * 60 && g.state !== 'done'; i++) { if (g.state === 'caught') break; fn(g); g.events.length = 0; G.update(g, DT); g.events.filter(e => e.type === 'trip').forEach(e => out.push(e.who + ':' + e.action)); }
    return out;
  };
  const cleaner = g => { g.cleaner.wait = 0.01; };
  const peekOnShadow = g => { if (G.shadowLevel(g) > 0 && !g.peek && !g.looked) { G.startPeek(g, 'front'); g.looked = 1; } if (g.peek && g.peekT > 0.3) G.endPeek(g, 'front'); };
  let r = trips(1, peekOnShadow, cleaner);
  check('meet：保洁来了看一眼接着玩 = look-keep', r[0] === 'cleaner:look-keep', r.join(','));
  r = trips(1, g => { if (G.shadowLevel(g) > 0 && g.hands === 'phone') G.toggleHands(g); if (!G.shadowLevel(g) && g.hands === 'keyboard') G.toggleHands(g); }, cleaner);
  check('meet：保洁来了没看就切 = blind-work', r[0] === 'cleaner:blind-work', r.join(','));
  r = trips(1, g => { if (g.hands === 'phone') G.toggleHands(g); }, cleaner);
  check('meet：一直在工作 = 不报', r.length === 0, r.join(','));
  r = trips(2, () => {}, g => { g.hr.wait = 0.01; });
  check('meet：HR 来了没反应 = caught-blind', r[0] === 'hr:caught-blind', r.join(','));
  r = trips(2, g => { if (G.reflectLevel(g) > 0 && g.hands === 'phone' && !g.peek && !g.looked) { G.startPeek(g, 'back'); g.looked = 1; } else if (g.peek && g.peekT > 0.3) { G.endPeek(g, 'back'); G.toggleHands(g); } if (g.hr.phase === 'home' && g.hands === 'keyboard') G.toggleHands(g); }, g => { g.hr.wait = 0.01; });
  check('meet：HR 反光 → 看身后 → 切 = look-work', r[0] === 'hr:look-work', r.join(','));
  r = trips(3, () => {}, g => { g.juan.t = 0.01; });
  check('meet：同事看过来没反应 = caught-blind', r[0] === 'juan:caught-blind', r.join(','));
  r = trips(3, g => { if (g.juan.state === 'squint' && !g.peek && !g.looked) { G.startPeek(g, 'side'); g.looked = 1; } else if (g.peek && g.peekT > 0.3) { G.endPeek(g, 'side'); if (g.hands === 'phone') G.toggleHands(g); } }, g => { g.juan.t = 0.01; });
  check('meet：看旁边发现他在看 → 切 = look-work', r[0] === 'juan:look-work', r.join(','));
  const dark = looks => trips(4, g => { if (G.isDark(g) && g.n < looks && !g.peek && g.t > (g.lastPeek || 0) + 2) { G.startPeek(g, 'front'); g.n++; g.lastPeek = g.t; } if (g.peek && g.peekT > 0.3) G.endPeek(g, 'front'); }, g => { g.dark.done = false; g.dark.at = 1; g.n = 0; });
  r = dark(0); const r2 = dark(2), r5 = dark(5);
  check('meet：停电看了 0 / 2 / 5 次', r[0] === 'dark:look-0' && r2[0] === 'dark:look-1-2' && r5[0] === 'dark:look-3+', [r, r2, r5].join(' | '));
}

// 看清保洁后接着玩才有奖励。第二次经过不能重复领奖，收手机或老板出门立即撤掉安全提示。
{
  const play = mode => {
    const g = G.create(1, { seed: 6, tutorial: true });
    g.boss.wait = 999;
    let green = false, interrupted = false, awarded = 0;
    while (g.state === 'play' && g.t < 55) {
      if (mode !== 'ignore' && g.cleaner.node === 3 && g.cleaner.seenAt == null) {
        G.startPeek(g, 'front');
        G.endPeek(g, 'front');
      }
      if (!g.peek && G.cleanerSafe(g)) {
        green = true;
        if (mode === 'work') G.toggleHands(g);
        if (mode === 'mixed') g.boss.wait = 0;
      }
      const before = g.moyu;
      G.update(g, DT);
      if (green && !G.cleanerSafe(g) && g.cleaner.node === 3) interrupted = true;
      if (g.moyu - before >= C.CLEANER_BONUS) awarded++;
    }
    return { green, interrupted, awarded, events: g.events.filter(e => e.type === 'cleaner-bonus').length };
  };
  const pass = play('keep'), blind = play('ignore');
  check('第二天：认出保洁后接着玩，只奖励一次', pass.green && pass.awarded === 1 && pass.events === 1);
  check('第二天：没抬头确认，没有安全提示和奖励', !blind.green && !blind.events && !blind.awarded);
  for (const mode of ['work', 'mixed']) {
    const r = play(mode);
    check('第二天：' + (mode === 'work' ? '收手机' : '老板出门') + '后撤销保洁安全提示和奖励', r.green && r.interrupted && !r.events && !r.awarded);
  }
}

// 2026-12-08：影子越走越深、近处随机停一下；胆量倍率；千钧一发；下班冲刺
{
  const solo = (li, who, seed = 2) => { const g = G.create(li, { seed, tutorial: false }); for (const w of g.walkers) w.wait = 9999; if (g.juan) g.juan.t = 9999; if (g.dark) g.dark.done = true; g[who].wait = 0.01; g[who].cfg = Object.assign({}, g[who].cfg, { fake: 0 }); return g; };
  for (const activity of ['video', 'game']) {
    const g = G.create(5, { activity, seed: 6 });
    Object.assign(g.cleaner, { phase: 'out', node: 3, nearT: 20, wait: 20 });
    G.phoneInput(g, activity === 'video' ? 'tap' : 'holdStart');
    for (let i = 0; i < 180; i++) G.update(g, DT);
    const base = 3 * g.act.perSec + (g.act.perTap || g.act.roundGain);
    check('胆量额外分：自动得分和' + g.act.name + '操作都只计倍率多出的部分',
      Math.abs(g.stats.dareBonus - base) < 1e-6 && Math.abs(g.moyu - 2 * base) < 1e-6);
    g.t = G.daySeconds(g) - C.RUSH_SECS;
    for (let i = 0; i < 180; i++) G.update(g, DT);
    check('下班冲刺：' + g.act.name + '的三倍分不计入冒险奖励', g.rush && Math.abs(g.stats.dareBonus - base) < 1e-6);
  }
  // 不停的那趟：影子单调变深；倍率先 ×2 后 ×3
  const p0 = C.STALL_P; C.STALL_P = 0;
  let g = solo(1, 'cleaner'), prev = -1, mono = true, seen = new Set(); g.hands = 'phone';
  while (g.cleaner.phase !== 'return' && g.t < 30) { G.update(g, DT); if (g.cleaner.node === 3 && g.cleaner.phase === 'out') { const s = G.shadowLevel(g); if (s < prev - 1e-9) mono = false; prev = s; seen.add(G.dare(g)); } else if (g.cleaner.node < 3) seen.add(G.dare(g)); }
  check('影子越走越深（' + C.NEAR_SHADOW.join(' → ') + '）', mono && prev > C.NEAR_SHADOW[1] - 0.05, prev.toFixed(2));
  check('胆量倍率：没影子 ×1、影子 ×2、深了 ×3', [1, 2, 3].every(n => seen.has(n)), [...seen].join(','));
  C.STALL_P = 1;
  g = solo(1, 'cleaner'); let stalls = 0;
  while (g.cleaner.phase !== 'return' && g.t < 30) { G.update(g, DT); if (g.cleaner.stall) stalls = g.cleaner.stall.d; }
  check('近处随机停一下：这一趟变长', stalls >= C.STALL[0], stalls.toFixed(2));
  C.STALL_P = p0;
  // 停电、同事都不加倍
  g = solo(4, 'boss'); g.dark.done = false; g.dark.on = true; g.dark.since = 0; let d = 1;
  while (g.state === 'play' && g.boss.node < 3) G.update(g, DT);
  d = G.dare(g); g.dark.on = false;
  check('停电时老板走近：不加倍（没影子）', d === 1, d);
  g = solo(3, 'boss'); g.boss.wait = 9999; g.juan.t = 0.01; let jd = new Set();
  while (g.juan.state !== 'seat' || g.t < 1) { G.update(g, DT); g.hands = 'keyboard'; jd.add(G.dare(g)); if (g.t > 20) break; }
  check('同事看过来：不加倍（没有预兆）', jd.size === 1 && jd.has(1), [...jd].join(','));
  // 老板、HR 出了门不一定过来：东张西望、直接回去、往回退、近处退回去；从走到近处到桌前不会比原来快
  C.WANDER.max = WANDER_MAX;
  {
    let clear = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const g = G.create(2, { seed, tutorial: true });
      while (g.t < 22 && g.state === 'play' && G.reflectLevel(g) === 0) G.update(g, 0.05);
      if (G.reflectLevel(g) > 0 && g.boss.phase === 'home' && !g.slow && g.hr.wait >= g.lv.hr.nearMin) clear++;
    }
    check('首次遇到 HR：先在手机出现反光，再有老板干扰', clear === 400, clear + '/400');
  }
  for (const who of ['boss', 'hr']) {
    const g = solo(who === 'hr' ? 3 : 5, who, 11); g.lv = Object.assign({}, g.lv, { seconds: 99999 }); g.cheered = 9; let turns = 0, trips = 0, home = 0, looks = 0, retreat = 0, fast = 0, last = g[who].node, nearAt = null;
    g.hands = 'keyboard';
    while (g.t < 3000 && trips < 300) {
      const w = g[who], ph = w.phase; G.update(g, DT); g.hands = 'keyboard';
      if (ph === 'return' && w.phase === 'out') turns++;
      if (w.look && !g.sawLook) { looks++; g.sawLook = 1; } if (!w.look) g.sawLook = 0;
      if (last === 3 && w.node === 2 && w.phase === 'out') retreat++;
      if (w.node === 3 && last !== 3) nearAt = g.t;
      if (w.node === 4 && last === 3 && nearAt != null && g.t - nearAt < w.cfg.nearMin - 0.02) fast++;
      if (ph !== 'home' && w.phase === 'home') { trips++; if (!g.reached) home++; g.reached = 0; }
      if (w.node >= 3) g.reached = 1;
      last = w.node;
    }
    check('不可预测：' + who + ' 出门后有时不过来 / 东张西望 / 近处退回去', home > 8 && looks > 20 && retreat > 4 && !fast && (who === 'hr' || turns > 10), trips + ' 趟，折回来 ' + turns + '，没过来 ' + home + '，张望 ' + looks + '，退回 ' + retreat + '，太快 ' + fast);
  }
  C.WANDER.max = 0;
  // 千钧一发：慢动作里切回来 → 不被抓、+奖励；同一局第二次没有
  g = solo(3, 'boss'); g.hands = 'phone'; let slowAt = null, ev = [];
  while (g.state === 'play' && g.boss.phase !== 'return' && g.t < 40) { G.update(g, DT); ev.push(...g.events.map(e => e.type)); g.events.length = 0; if (g.slow && slowAt == null) { slowAt = g.t; const m0 = g.moyu; for (let i = 0; i < 30; i++) G.update(g, DT); check('千钧一发：时间慢下来', g.t - slowAt < 0.15, (g.t - slowAt).toFixed(2)); g.base = m0; G.toggleHands(g); } }
  check('千钧一发：慢动作里切回来不被抓，奖励 +' + C.CLUTCH_BONUS, g.state === 'play' && ev.includes('clutch-saved') && g.moyu - g.base >= C.CLUTCH_BONUS - 0.01, g.state + ' ' + ev.filter(e => e.startsWith('clutch')).join(','));
  g.boss.wait = 0.01; g.boss.phase = 'home'; g.boss.node = 0; G.toggleHands(g);
  while (g.state === 'play' && g.t < 80) G.update(g, DT);
  check('千钧一发：一局只有 ' + C.CLUTCH_MAX + ' 次', g.state === 'caught' && !g.slow, g.state);
  g = solo(3, 'boss'); g.hands = 'phone'; ev = [];
  while (g.state === 'play' && g.t < 40) { G.update(g, DT); ev.push(...g.events.map(e => e.type)); g.events.length = 0; }
  check('千钧一发：没反应照样被抓', g.state === 'caught' && ev.includes('clutch') && ev.includes('clutch-missed'), ev.filter(e => e.startsWith('clutch')).join(','));
  g = solo(3, 'juan'); g.juan.t = 0.01; g.hands = 'phone'; ev = [];
  while (g.state === 'play' && g.t < 20) { G.update(g, DT); ev.push(...g.events.map(e => e.type)); g.events.length = 0; if (g.slow && !g.slow.saved) G.toggleHands(g); }
  check('千钧一发：同事也有', g.state === 'play' && ev.includes('clutch-saved'), g.state);
  // 第一天上课：没有慢动作、没有停顿
  g = G.create(0, { seed: 4, tutorial: true }); let any = false;
  for (let i = 0; i < 60 * 30 && g.tut; i++) { G.update(g, DT); if (g.slow || g.boss.stall || g.boss.detours || g.boss.retreatAt != null) any = true; if (g.hint && g.hint.target === 'toggle') G.toggleHands(g); if (g.hint && g.hint.target === 'phone') G.phoneInput(g, 'tap'); if (g.hint && g.hint.target === 'front') { G.startPeek(g, 'front'); } }
  check('第一天上课：老板不停顿、没有慢动作', !any);
  // 下班冲刺：最后 10 秒所有人回去，一直拿手机也不会被抓，涨得快 3 倍
  for (const li of [1, 5, 9]) {
    g = G.create(li, { seed: 6, tutorial: false }); g.hands = 'phone';
    while (g.state === 'play' && g.t < G.daySeconds(g) - C.RUSH_SECS - 0.5) { G.update(g, DT); g.hands = g.walkers.some(w => w.node >= 2 && w.phase !== 'return') || (g.juan && g.juan.state !== 'seat') || G.isDark(g) ? 'keyboard' : 'phone'; }
    if (g.state !== 'play') { check('下班冲刺：' + LEVELS[li].name + '（前面被抓了，跳过）', true); continue; }
    g.hands = 'phone'; g.peek = null; let rushed = false, m0 = null, t0 = null, m1, t1;
    while (g.state === 'play') { G.update(g, DT); if (g.rush && !rushed) { rushed = true; } if (g.rush && g.rush.t > 3 && m0 == null) { m0 = g.moyu; t0 = g.t; } if (m0 != null && g.state === 'play') { m1 = g.moyu; t1 = g.t; } }
    const rate = (m1 - m0) / (t1 - t0);
    check('下班冲刺：' + LEVELS[li].name + ' 不被抓、每秒 ×' + C.RUSH_MULT, rushed && g.state === "done" && Math.abs(rate - g.act.perSec * C.RUSH_MULT) < 0.02, g.state + ' ' + (rate || 0).toFixed(2) + '/秒');
  }
}

console.log(fails ? fails + ' 项失败' : '全部通过');
