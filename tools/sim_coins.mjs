// 估算每天能攒多少休息币（工位装修定价用，见 1.2计划_工位装修和新内容.md 2.2）。
// 用法：node tools/sim_coins.mjs <封顶 1|0> <video|game>
import { run } from './sim_balance.mjs';
import { LEVELS, CONFIG as C } from '../src/logic/config.js';
const N = 80; const CAP = +process.argv[2]; const ACT = process.argv[3] || 'video';
const out = [];
for (const [who, tps] of [['novice', 2], ['skilled', 3]]) {
  let cum = 0; const row = [];
  for (let li = 0; li < 36; li++) {
    const lv = LEVELS[li]; let coins = 0, wins = 0;
    for (let s = 1; s <= N; s++) {
      const g = run(li, who, s, ACT, true, tps);   // 用一次继续
      if (g.state === 'done' && g.moyu >= lv.stars[0]) {
        wins++;
        const st = g.moyu >= lv.stars[2] ? 3 : g.moyu >= lv.stars[1] ? 2 : 1;
        coins += C.COIN_CLEAR + Math.floor(Math.min(g.moyu, CAP ? lv.stars[2] : 1e9) - lv.target) + (st === 3 ? C.COIN_3STAR : 0);
      }
    }
    const per = wins ? coins / wins : 0; cum += per;
    if ([0, 1, 2, 5, 11, 17, 23, 35].includes(li)) row.push(`第${li + 1}天 每次过关${per.toFixed(0)} 累计${cum.toFixed(0)}`);
  }
  out.push(who + ' 每秒' + tps + '下: ' + row.join(' | '));
}
console.log(out.join('\n'));
