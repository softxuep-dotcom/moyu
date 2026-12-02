// 平衡模拟：用带反应时间的机器人（naive 一见预兆就切 / smart 先看再切 / pro 先切再看）各打 60 局，输出被抓数和摸鱼值分布。
// 用法：node tools/sim_balance.js . [反应秒数=0.6] [关卡下标 0-5，逗号分隔] [策略，逗号分隔]
// 周一到周六的策略模拟（带人类反应时间）
const fs = require('fs'), path = require('path');
const root = process.argv[2];
global.window = global;
eval(fs.readFileSync(path.join(root, 'js/config.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'js/game.js'), 'utf8'));
const G = MY.Game, C = MY.CONFIG, DT = 1 / 60;

// naive：一见阴影/反光就切工作，不看是谁；不管卷王咳嗽和 Wi-Fi，只在卷王起身时切
// smart：阴影先看前方、反光先看身后，确认是老板/HR 才切；卷王咳嗽演 3 秒；Wi-Fi 变红演到变绿
function run(li, strategy, seed, act, react) {
  const g = G.create(li, { seed, activity: act, tutorial: false });
  let now = 0, prevShadow = 0, prevRefl = 0, queue = [], peekUntil = -1, peekDir = null;
  let swipeAt = 0, actUntil = -1, reportSeen = false, urgentWatch = false, itSeen = 0;
  const rnd = (() => { let a = seed * 9973 + li; return () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();
  const schedule = (what) => { if (!queue.some(q => q.what === what)) queue.push({ what, at: now + react }); };
  while (g.state === 'play') {
    now += DT;
    if (g.cutscene) { G.update(g, DT); continue; }
    const sh = G.shadowLevel(g), rf = G.reflectLevel(g);
    // 摸鱼操作
    if (g.act.input === 'hold') {
      const want = g.hands === 'phone' && !g.peek;
      if (want && !g.holding) G.phoneInput(g, 'holdStart');
    } else if (now >= swipeAt && g.hands === 'phone' && !g.peek) { G.phoneInput(g, 'swipe'); swipeAt = now + 2.2 + rnd() * 1.2; }
    if (sh > prevShadow + 1e-6) schedule('shadow');
    if (rf > prevRefl + 1e-6) schedule('reflect');
    prevShadow = sh; prevRefl = rf;
    if (g.juan && g.juan.state === 'report' && !reportSeen) { reportSeen = true; urgentWatch = true; schedule('alarm'); }
    if (g.juan && g.juan.state === 'seat') reportSeen = false;
    if (g.stats.itCalls > itSeen) { itSeen = g.stats.itCalls; urgentWatch = true; schedule('alarm'); }
    if (strategy === 'smart' || strategy === 'pro') {
      if (G.coughing(g) && g.hands === 'phone' && actUntil < now) schedule('cough');
      if (G.wifiLevel(g) === 2 && g.hands === 'phone' && actUntil < now) schedule('wifi');
    }
    while (queue.length && now >= queue[0].at && !g.peek) {
      const what = queue.shift().what;
      if (what === 'shadow' || what === 'reflect') {
        if (strategy === 'naive') { if (g.hands === 'phone') G.toggleHands(g); }
        else if (strategy === 'pro') {
          if (g.hands === 'phone') G.toggleHands(g);
          peekDir = what === 'shadow' ? 'front' : 'back'; G.startPeek(g, peekDir); peekUntil = now + 0.5;
        }
        else if (g.hands === 'phone') { peekDir = what === 'shadow' ? 'front' : 'back'; G.startPeek(g, peekDir); peekUntil = now + 0.5; }
      } else if (what === 'alarm') { if (g.hands === 'phone') G.toggleHands(g); }
      else if (what === 'cough') { if (g.hands === 'phone') G.toggleHands(g); actUntil = now + 3; }
      else if (what === 'wifi') { if (g.hands === 'phone') G.toggleHands(g); actUntil = now + 0.1; }
      else if (what === 'back') { if (g.hands === 'keyboard') G.toggleHands(g); }
    }
    if (g.peek && now >= peekUntil) {
      const w = peekDir === 'front' ? g.boss : g.hr;
      const coming = (w.phase === 'out' && w.node >= 2) || w.phase === 'inspect';
      G.endPeek(g);
      if (coming && g.hands === 'phone') G.toggleHands(g);
    }
    // 什么时候回去摸鱼
    if (g.hands === 'keyboard' && !queue.some(q => q.what === 'back') && now >= actUntil) {
      let ok;
      const bossSafe = g.boss.phase === 'home' || (g.boss.phase === 'return' && g.boss.node <= 2);
      const hrSafe = !g.hr || g.hr.phase === 'home' || (g.hr.phase === 'return' && g.hr.node <= 2);
      if (strategy === 'naive') ok = sh === 0 && rf === 0;
      else if (strategy === 'pro') ok = bossSafe && hrSafe && !(g.boss.phase === 'out' && g.boss.node >= 2);
      else ok = bossSafe && hrSafe;
      if (strategy !== 'naive' && G.wifiLevel(g) >= 1 && g.traffic > 40) ok = false; // 等流量降下来
      if (urgentWatch && g.boss.phase !== 'home') ok = false;
      if (urgentWatch && g.boss.phase === 'home' && !g.boss.pendingUrgent) urgentWatch = false;
      if (ok) schedule('back');
    }
    G.update(g, DT);
  }
  return g;
}

const react = +(process.argv[3] || 0.6);
const only = process.argv[4] ? process.argv[4].split(',').map(Number) : [0, 1, 2, 3, 4, 5];
console.log('反应时间', react);
for (const li of only) {
  const lv = MY.LEVELS[li];
  for (const strat of (process.argv[5] || 'naive,smart,pro').split(',')) {
    for (const act of lv.activities) {
      const rs = []; for (let s = 1; s <= 60; s++) rs.push(run(li, strat, s, act, react));
      const done = rs.filter(g => g.state === 'done'), caught = rs.length - done.length;
      const m = done.map(g => g.moyu).sort((a, b) => a - b);
      const pct = p => m.length ? m[Math.floor((m.length - 1) * p)].toFixed(0) : '-';
      const by = {}; rs.filter(g => g.caught).forEach(g => { by[g.caught.by] = (by[g.caught.by] || 0) + 1; });
      const it = (rs.reduce((a, g) => a + g.stats.itCalls, 0) / rs.length).toFixed(1);
      const rep = (rs.reduce((a, g) => a + g.stats.reports, 0) / rs.length).toFixed(1);
      console.log(`${lv.name} ${act.padEnd(5)} ${strat.padEnd(5)} 被抓 ${String(caught).padStart(2)}/60 ${JSON.stringify(by).padEnd(22)} p10/p50/p90 ${pct(.1)}/${pct(.5)}/${pct(.9)}  IT电话 ${it} 告状 ${rep}`);
    }
  }
}
