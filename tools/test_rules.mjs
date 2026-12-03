// 规则测试：周三到周五的教学、同事随机看你、停电、第 7 天以后、HR 抓人与复活、打小游戏、HR 不投影、脚步时机、战绩榜。
// 用法：node tools/test_rules.mjs .
import { Game as G } from '../src/logic/game.js';
import { CONFIG as C, LEVELS } from '../src/logic/config.js';
import { addRecord, dayRecords, bestTotal, RECORD_KEEP } from '../src/logic/records.js';
const MY = { LEVELS, CONFIG: C };
const DT = 1 / 60;
let fails = 0;
const check = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!cond) fails++; };

// 周四教学
{
  const g = G.create(3, { seed: 4, tutorial: true }); const log = []; let last = '';
  for (let i = 0; i < 60 * 60 && g.state === 'play' && g.tut; i++) {
    const st = g.tut.step; if (st !== last) { log.push(st + '@' + g.t.toFixed(1) + (g.frozen ? '*' : '')); last = st; }
    if (i % 120 === 0) G.phoneInput(g, 'tap');
    if (st === 'peek' && !g.peek) G.startPeek(g, 'back');
    if (st === 'switch') { G.endPeek(g); G.toggleHands(g); }
    G.update(g, DT);
  }
  check('周四教学走完', !g.tut && g.state === 'play', log.join(' > '));
}
// 周三教学：同事一定会看过来，按提示做能走完
{
  const g = G.create(2, { seed: 4, tutorial: true }); const log = []; let last = '';
  for (let i = 0; i < 60 * 80 && g.state === 'play' && g.tut; i++) {
    const st = g.tut.step; if (st !== last) { log.push(st + '@' + g.t.toFixed(1) + (g.frozen ? '*' : '')); last = st; }
    if (i % 120 === 0) G.phoneInput(g, 'tap');
    if (st === 'peek' && !g.peek) G.startPeek(g, 'side');
    if (st === 'switch') { G.endPeek(g); G.toggleHands(g); }
    if (st === 'wait-juan') { if (g.boss.node >= 2 && g.hands === 'phone') G.toggleHands(g); if (g.boss.phase === 'home' && g.hands === 'keyboard') G.toggleHands(g); }
    G.update(g, DT);
  }
  check('周三教学走完', !g.tut && g.state === 'play', log.join(' > '));
}
// 周五教学：停电 → 看前方 → 松开
{
  const g = G.create(4, { seed: 4, tutorial: true }); g.hr.wait = 999; g.juan.t = 999; const log = []; let last = '';
  for (let i = 0; i < 60 * 80 && g.state === 'play' && g.tut; i++) {
    const st = g.tut.step; if (st !== last) { log.push(st + '@' + g.t.toFixed(1) + (g.frozen ? '*' : '')); last = st; }
    if (i % 120 === 0) G.phoneInput(g, 'tap');
    if (st === 'peek' && !g.peek) G.startPeek(g, 'front');
    if (st === 'release') G.endPeek(g);
    if (st === 'wait-dark') { if (g.boss.node >= 2 && g.hands === 'phone') G.toggleHands(g); if (g.boss.phase === 'home' && g.hands === 'keyboard') G.toggleHands(g); }
    G.update(g, DT);
  }
  check('周五教学走完', !g.tut && g.state === 'play', log.join(' > '));
}
// 同事：最后一刻拿着手机就输，在工作就没事；看完至少隔 interval[0] 秒；没有影子和声音
{
  const quiet = g => { g.boss.wait = 9999; g.cleaner.wait = 9999; return g; };
  let g = quiet(G.create(2, { seed: 1 })); const cfg = g.juan.cfg; const marks = {};
  while (g.state === 'play') { G.update(g, DT); if (!marks[g.juan.state]) marks[g.juan.state] = g.t; if (G.shadowLevel(g) || g.events.some(e => e.type === 'arrive')) marks.leak = true; }
  check('同事：看完还在休息就输', g.caught && g.caught.by === 'juan' && Math.abs(g.t - (cfg.firstDelay + cfg.squint + cfg.stare)) < 0.1 && !marks.leak, 't=' + g.t.toFixed(2));
  G.revive(g);
  check('同事：继续一次后转回去', g.state === 'play' && g.juan.state === 'seat' && g.juan.t >= cfg.interval[0]);
  g = quiet(G.create(2, { seed: 1 })); while (g.juan.state !== 'stare') G.update(g, DT);
  G.toggleHands(g); while (g.juan.state === 'stare') G.update(g, DT);
  check('同事：看完时在工作就没事', g.state === 'play' && g.juan.t >= cfg.interval[0], 't=' + g.juan.t.toFixed(1));
}
// 停电：第 20 秒开始、停够时长、一天一次；期间没有影子
for (const [li, dur] of [[4, 45], [5, 45], [9, 75]]) {
  const g = G.create(li, { seed: 3 }); g.hr.wait = 9999; g.juan.t = 9999; g.cleaner.wait = 9999; g.hands = 'keyboard';
  let on = [], off = [], leak = 0, lit = 0;
  while (g.state === 'play') {
    const was = G.isDark(g); g.events.length = 0; G.update(g, DT); g.hands = 'keyboard';
    if (!was && G.isDark(g)) on.push(g.t); if (was && !G.isDark(g)) off.push(g.t);
    if (G.isDark(g) && G.shadowLevel(g) > 0) leak++;
    if (!G.isDark(g) && G.shadowLevel(g) > 0) lit++;
  }
  check('停电：' + LEVELS[li].name + ' 第 20 秒起停 ' + dur + ' 秒', on.length === 1 && off.length === 1 && Math.abs(on[0] - 20) < 0.1 && Math.abs(off[0] - on[0] - dur) < 0.1 && !leak && lit > 0, on.map(x => x.toFixed(1)) + ' → ' + off.map(x => x.toFixed(1)));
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
  check('天数：三条线递增、天号连续', L.every((l, i) => l.day === i + 7 && l.target === l.stars[0] && l.stars[0] < l.stars[1] && l.stars[1] < l.stars[2] && l.stars[0] > 20), '第 7 天 ' + L[0].stars + '，最后一天 ' + L[L.length - 1].stars);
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
  // 打小游戏：按住几秒得几分
  for (const [sec, pts] of [[2, 0], [2.9, 0], [3, 4.5], [5, 4.5], [6, 9], [7, 9], [9, 13.5]]) {
    const g = quiet('game'); G.phoneInput(g, 'holdStart'); wait(g, sec); G.phoneInput(g, 'holdEnd'); wait(g, 1);
    check('打小游戏：按住 ' + sec + ' 秒 = ' + pts, near(g.moyu, pts), g.moyu.toFixed(2));
  }
  { const g = quiet('game'); for (let i = 0; i < 2; i++) { G.phoneInput(g, 'holdStart'); wait(g, 2); G.phoneInput(g, 'holdEnd'); wait(g, 0.5); } check('打小游戏：2 秒 + 2 秒不累积', g.moyu === 0, String(g.moyu)); }
  for (const [name, cut] of [['抬头', g => G.startPeek(g, 'front')], ['看旁边', g => G.startPeek(g, 'side')], ['看身后', g => G.startPeek(g, 'back')], ['切回工作', g => G.toggleHands(g)], ['松手', g => G.phoneInput(g, 'holdEnd')]]) {
    const g = quiet('game'); G.phoneInput(g, 'holdStart'); wait(g, 4); cut(g); const a = g.moyu; G.endPeek(g); wait(g, 2);
    check('打小游戏：第 4 秒' + name + '，到账的 4.5 不丢、剩下的白打、回来要重新按', near(a, 4.5) && near(g.moyu, 4.5) && g.round === 0 && !g.holding, g.moyu.toFixed(2));
  }
  { const g = quiet('game'); wait(g, 118); G.phoneInput(g, 'holdStart'); while (g.state === 'play') G.update(g, DT); check('打小游戏：下班时没打完的不算', g.moyu === 0, String(g.moyu)); }
  // 刷视频：每下 0.22，没有上限，不按不涨
  { const g = quiet('video'); wait(g, 5); check('刷视频：不按不涨', g.moyu === 0); for (let i = 0; i < 100; i++) { G.phoneInput(g, 'tap'); G.update(g, DT); } check('刷视频：按 100 下 = 22，连点没有上限', near(g.moyu, 22), g.moyu.toFixed(2)); const a = g.moyu; wait(g, 10); check('刷视频：停手就停', g.moyu === a); }
  { const g = quiet('video'); G.startPeek(g, 'front'); G.phoneInput(g, 'tap'); const a = g.moyu; G.endPeek(g); G.toggleHands(g); G.phoneInput(g, 'tap'); wait(g, 1); G.phoneInput(g, 'tap'); G.toggleHands(g); G.phoneInput(g, 'tap'); check('刷视频：抬头、收手机、工作、掏手机时按都不算', a === 0 && g.moyu === 0, String(g.moyu)); }
  { const g = quiet('video'); const c0 = g.contentIndex; for (let i = 0; i < 60; i++) { G.phoneInput(g, 'tap'); G.update(g, DT); } const c = g.contentIndex - c0; check('刷视频：狂按 1 秒画面最多换 3 次左右，分数全算', c <= 4 && c >= 2 && near(g.moyu, 13.2), c + ' 次 ' + g.moyu.toFixed(1)); }
  { const g = quiet('video'); g.frozen = true; for (let i = 0; i < 50; i++) G.phoneInput(g, 'tap'); check('刷视频：教学暂停时按不算', g.moyu === 0); }
  // 看小说：不点也涨，点了不多涨，抬头和工作时停
  { const g = quiet('novel'); wait(g, 10); check('看小说：10 秒不点 = 9.5，自动翻页', near(g.moyu, 9.5) && g.page === 3, g.moyu.toFixed(2) + ' 第 ' + g.page + ' 页'); for (let i = 0; i < 60; i++) { G.phoneInput(g, 'tap'); G.update(g, DT); } check('看小说：狂点 1 秒不多涨', near(g.moyu, 10.45), g.moyu.toFixed(2)); }
  { const g = quiet('novel'); G.startPeek(g, 'front'); wait(g, 2); const a = g.moyu; G.endPeek(g); wait(g, 1); const b = g.moyu; G.toggleHands(g); wait(g, 3); const c = g.moyu; G.toggleHands(g); wait(g, 0.5); const d = g.moyu; wait(g, 1); check('看小说：抬头 0、看 1 秒 0.95、工作 0、切到休息接着自动涨', a === 0 && near(b, 0.95) && near(c, b) && near(d, b) && near(g.moyu, b + 0.95), [a, b, c, d, g.moyu].map(x => x.toFixed(2)).join(' / ')); }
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
console.log(fails ? fails + ' 项失败' : '全部通过');
