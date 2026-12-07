// 平衡模拟：像真人的机器人各打 N 局，输出首次过关率、三星率、输给谁、放松值分布。
// 用法：node tools/sim_balance.mjs . [局数=200] [关卡下标 0-35，逗号分隔] [玩家，逗号分隔]
// 每秒点几下（tps）按 Poki 1.0 真人数据下调（原来 6 / 4.5 / 5，高估了第二天以后的过关率）
// 玩家：skilled 熟练（先切回工作再看是谁）· novice 新手（一见影子就切、看完就忘、反应慢）· careless 不看旁边、停电也不抬头
// 机器人不会无聊也不会手滑，结果只能当参考，真人试玩为准。
import { Game as G } from '../src/logic/game.js';
import { LEVELS } from '../src/logic/config.js';
const DT = 1 / 60;
const P = {
  //        反应时间      走神概率/多花秒数   看旁边间隔      停电时看前方间隔   刷视频每秒按几下
  skilled:  { react: [0.5, 0.9], lapse: 0.05, slip: 1.2, side: [3.2, 4.8], dark: [2.0, 3.0], verify: true, tps: 3 },
  novice:   { react: [0.7, 1.2], lapse: 0.08, slip: 1.5, side: [4.5, 7.5], dark: [3.0, 4.5], verify: false, tps: 2 },
  careless: { react: [0.6, 1.0], lapse: 0.05, slip: 1.2, side: null, dark: null, verify: false, tps: 2.5 },
};

export function run(li, who, seed, act, revive, tps) {
  const p = P[who];
  const g = G.create(li, { seed, activity: act, tutorial: false });
  let a = seed * 9973 + 17; const rnd = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const pick = r => r[0] + rnd() * (r[1] - r[0]);
  const delay = () => pick(p.react) + (rnd() < p.lapse ? p.slip : 0);
  let now = 0, prevSh = 0, prevRf = 0, queue = [], peekUntil = -1, peekDir = null, tapAcc = 0, sideAt = 4, darkAt = 0, backAt = -1, hold = null, checked = false;
  const add = what => { if (!queue.some(q => q.what === what)) queue.push({ what, at: now + delay() }); };
  const look = dir => { peekDir = dir; G.startPeek(g, dir); peekUntil = now + 0.45; };
  while ((g.state === 'play' || (g.state === 'caught' && revive && !g.reviveUsed)) && now < 900) {
    if (g.state === 'caught') { G.revive(g); queue = []; peekUntil = -1; peekDir = null; hold = null; backAt = now + 1; continue; }
    now += DT;
    const sh = G.shadowLevel(g), rf = G.reflectLevel(g), onPhone = g.hands === 'phone';
    if (g.act.input === 'hold') { if (onPhone && !g.peek && !g.holding) G.phoneInput(g, 'holdStart'); }
    else if (g.act.input === 'tap' && onPhone && !g.peek) { tapAcc += DT * (tps || p.tps); while (tapAcc >= 1) { tapAcc--; G.phoneInput(g, 'tap'); } }
    if (g.tea?.active) {
      queue = [];
      if (g.hands === 'keyboard') G.toggleHands(g);
      if (g.peek) G.endPeek(g);
      if (g.t >= g.tea.start+19.8 && onPhone) G.toggleHands(g);
      G.update(g,DT); continue;
    }
    const free = g.act.input !== 'hold' || g.round < 0.3;   // 打小游戏：打完一局再抬头
    if (sh > prevSh + 1e-6) add('shadow');
    if (rf > prevRf + 1e-6 && onPhone) add('reflect');
    prevSh = sh; prevRf = rf;
    if (free && onPhone && !g.peek && p.side && g.juan && now >= sideAt) { look('side'); sideAt = now + pick(p.side); }
    else if (free && onPhone && !g.peek && p.dark && G.isDark(g) && now >= darkAt) { look('front'); darkAt = now + pick(p.dark); }
    for (const q of queue.slice()) {
      if (now < q.at) continue;
      queue.splice(queue.indexOf(q), 1);
      if (g.hands === 'phone') { G.toggleHands(g); hold = q.what; backAt = -1; if (p.verify) look(q.what === 'shadow' ? 'front' : 'back'); }
    }
    if (g.peek && now >= peekUntil) {
      const seen = peekDir; G.endPeek(g); peekDir = null;
      if (seen === 'side') {
        if (g.juan.state !== 'seat') { if (g.hands === 'phone') G.toggleHands(g); hold = 'juan'; backAt = -1; }
      } else if (onPhone) {
        const w = seen === 'front' ? g.boss : g.hr;
        if (w && w.phase === 'out' && w.node >= 2) { G.toggleHands(g); hold = seen === 'front' ? 'shadow' : 'reflect'; backAt = -1; }
      }
    }
    if (g.hands === 'keyboard') {
      // 危险过去以后，隔一个反应时间再回去休息
      const boss = g.boss.phase === 'inspect' || (g.boss.phase === 'out' && g.boss.node >= 2) || (g.boss.phase === 'return' && g.boss.node >= 3);
      const hr = g.hr && (g.hr.phase === 'inspect' || (g.hr.phase === 'out' && g.hr.node >= 2) || (g.hr.phase === 'return' && g.hr.node >= 3));
      const juan = hold === 'juan' && g.juan && g.juan.state !== 'seat';
      const danger = p.verify ? boss || hr || juan : sh > 0 || hr || boss && G.isDark(g) || juan;
      if (danger) backAt = -1;
      else if (backAt < 0) backAt = now + delay() + 0.2;
      // 熟练玩家回去之前先看一眼旁边
      else if (now >= backAt && p.verify && g.juan && hold !== 'juan' && !checked) { checked = true; look('side'); backAt = now + 0.5; }
      else if (now >= backAt) { G.toggleHands(g); backAt = -1; if (checked) sideAt = now + pick(p.side); checked = false; if (hold === 'juan') sideAt = now + 8 + rnd() * 2; hold = null; }
    }
    G.update(g, DT);
  }
  return g;
}

if (process.argv[1] && process.argv[1].endsWith('sim_balance.mjs')) {
  const N = +(process.argv[3] || 200);
  const which = (process.argv[4] || '0,1,2,3,4,5').split(',').map(Number);
  const who = (process.argv[5] || 'skilled,novice,careless').split(',');
  for (const li of which) for (const w of who) {
    const lv = LEVELS[li];
    for (const act of lv.activities) {
      const rs = []; for (let s = 1; s <= N; s++) rs.push(run(li, w, s, act, false));
      const by = {}; rs.filter(g => g.caught && g.state === 'caught').forEach(g => { by[g.caught.by] = (by[g.caught.by] || 0) + 1; });
      const q = (arr, k) => (arr.length ? arr[Math.floor((arr.length - 1) * k)] : 0);
      {
        const m = rs.filter(g => g.state === 'done').map(g => g.moyu).sort((x, y) => x - y);
        const rv = []; for (let x = 1; x <= N; x++) { const g = run(li, w, x, act, true); if (g.state === 'done' && g.moyu >= lv.stars[0]) rv.push(g); }
        const pct = n => Math.round(100 * n / N) + '%';
        console.log(`${lv.name} ${act.padEnd(5)} ${w.padEnd(8)} 首次过关 ${pct(m.filter(x => x >= lv.stars[0]).length).padStart(4)} 用一次继续 ${pct(rv.length).padStart(4)} 三星 ${pct(m.filter(x => x >= lv.stars[2]).length).padStart(4)} 被叫走 ${pct(N - m.length).padStart(4)} ${JSON.stringify(by).padEnd(32)} 分 p10/p25/p50/p75/p90 ${[.1, .25, .5, .75, .9].map(k => q(m, k).toFixed(0)).join('/')}`);
      }
    }
  }
}
