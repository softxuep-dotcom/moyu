// 规则测试：周四到周六的教学流程、开会、IT 过场、HR 抓人与复活、打小游戏、HR 不投影。
// 用法：node tools/test_rules.js .
const fs = require('fs'), path = require('path');
global.window = global;
eval(fs.readFileSync(path.join(process.argv[2], 'js/config.js'), 'utf8'));
eval(fs.readFileSync(path.join(process.argv[2], 'js/game.js'), 'utf8'));
const G = MY.Game, DT = 1 / 60;
let fails = 0;
const check = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + (info ? '  ' + info : '')); if (!cond) fails++; };

// 周四教学
{
  const g = G.create(3, { seed: 4, tutorial: true }); const log = []; let last = '';
  for (let i = 0; i < 60 * 60 && g.state === 'play' && g.tut; i++) {
    const st = g.tut.step; if (st !== last) { log.push(st + '@' + g.t.toFixed(1) + (g.frozen ? '*' : '')); last = st; }
    if (i % 120 === 0) G.phoneInput(g, 'swipe');
    if (st === 'peek' && !g.peek) G.startPeek(g, 'back');
    if (st === 'switch') { G.endPeek(g); G.toggleHands(g); }
    G.update(g, DT);
  }
  check('周四教学走完', !g.tut && g.state === 'play', log.join(' > '));
}
// 周五教学
{
  const g = G.create(4, { seed: 4, tutorial: true }); g.hr.wait = 999; const log = []; let last = '';
  for (let i = 0; i < 60 * 60 && g.state === 'play' && g.tut; i++) {
    const st = g.tut.step; if (st !== last) { log.push(st + '@' + g.t.toFixed(1) + ' 流量' + g.traffic.toFixed(0) + (g.frozen ? '*' : '')); last = st; }
    if (i % 120 === 0) G.phoneInput(g, 'swipe');
    if (g.boss.node >= 2 && g.hands === 'phone') G.toggleHands(g);
    if (g.boss.phase === 'home' && g.hands === 'keyboard' && !g.frozen && st !== 'act') G.toggleHands(g);
    if (st === 'act') G.toggleHands(g);
    G.update(g, DT);
  }
  check('周五教学走完', !g.tut, log.join(' > '));
}
// 周五开会：30–60 秒老板不出门
{
  let outDuring = 0, runs = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const g = G.create(4, { seed, tutorial: false }); g.hands = 'keyboard';
    let leftAt = [];
    for (let i = 0; i < 60 * 120 && g.state === 'play'; i++) {
      const before = g.boss.phase; G.update(g, DT);
      if (before === 'home' && g.boss.phase === 'out') leftAt.push(g.t);
    }
    runs++; outDuring += leftAt.filter(t => t >= 30 && t < 60).length;
  }
  check('周五 15:00–16:00 老板没出过门', outDuring === 0, '30 局里开会时段出门次数 ' + outDuring);
}
// IT 打电话：过场期间世界暂停，之后老板紧急出门
{
  const g = G.create(4, { seed: 7, tutorial: false });
  g.boss.wait = 999; if (g.hr) g.hr.wait = 999; if (g.cleaner) g.cleaner.wait = 999; g.juan.cfg = Object.assign({}, g.juan.cfg, { up: 0 });
  let i = 0; while (!g.cutscene && i++ < 60 * 60) { if (i % 60 === 0) G.phoneInput(g, 'swipe'); G.update(g, DT); }
  const t0 = g.t; for (let k = 0; k < 30; k++) G.update(g, DT);
  check('流量满了触发 IT 过场', i < 60 * 60 && g.stats.itCalls === 1, '用时 ' + t0.toFixed(1) + ' 秒');
  check('过场期间游戏时间不走', g.t === t0);
  for (let k = 0; k < 120; k++) G.update(g, DT);
  const inMeet = G.inMeeting(g);
  check('过场后老板被叫来（开会中就等散会）', inMeet ? g.boss.pendingUrgent : (g.boss.phase === 'out' && g.boss.urgent), 't=' + g.t.toFixed(1) + ' 开会=' + inMeet + ' pending=' + g.boss.pendingUrgent);
  while (G.inMeeting(g) || (g.boss.phase === 'home' && g.t < 70)) { G.update(g, DT); if (g.state !== 'play') break; }
  check('散会后老板紧急出门', g.boss.phase !== 'home' && g.boss.tripUrgent, 't=' + g.t.toFixed(1) + ' ' + g.boss.phase);
}
// 被 HR 抓 → 复活 → HR 离开
{
  const g = G.create(3, { seed: 3, tutorial: false }); g.boss.wait = 999; g.cleaner.wait = 999; g.juan.cfg = Object.assign({}, g.juan.cfg, { up: 0 });
  while (g.state === 'play') G.update(g, DT);
  check('被 HR 抓到', g.caught && g.caught.by === 'hr', g.caught && g.caught.by);
  G.revive(g);
  check('复活后 HR 转身离开', g.hr.phase === 'return', g.hr.phase + ' node' + g.hr.node);
}
// 打小游戏：按住才涨，松手不涨
{
  const g = G.create(5, { seed: 2, activity: 'game', tutorial: false }); g.boss.wait = 999; g.hr.wait = 999; g.cleaner.wait = 999;
  for (let k = 0; k < 60; k++) G.update(g, DT);
  const a = g.moyu; G.phoneInput(g, 'holdStart'); for (let k = 0; k < 60; k++) G.update(g, DT);
  const b = g.moyu; G.phoneInput(g, 'holdEnd'); for (let k = 0; k < 60; k++) G.update(g, DT);
  check('打小游戏：松手不涨、按住 1.2/秒', a < 0.01 && Math.abs(b - a - 1.2) < 0.05 && Math.abs(g.moyu - b) < 0.01, [a, b, g.moyu].map(x => x.toFixed(2)).join(' / '));
}
// HR 不在桌上投影、也不震动；反光只在她靠近时出现
{
  const g = G.create(3, { seed: 5, tutorial: false }); g.boss.wait = 999; g.cleaner.wait = 999; g.hands = 'keyboard';
  let maxShadow = 0, refl = 0, hrNear = 0;
  for (let i = 0; i < 60 * 60; i++) { G.update(g, DT); maxShadow = Math.max(maxShadow, G.shadowLevel(g)); refl = Math.max(refl, G.reflectLevel(g)); hrNear += g.events.filter(e => e.type === 'near' && e.who === 'hr').length; g.events.length = 0; }
  check('HR 不投影、不震动、有反光', maxShadow === 0 && hrNear === 0 && refl > 0, 'shadow ' + maxShadow + ' refl ' + refl);
}
console.log(fails ? fails + ' 项失败' : '全部通过');
