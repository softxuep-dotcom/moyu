// Poki 埋点（developers.poki.com/guide/game-events）。其他平台 measure() 什么都不做。
// 规则：start / complete / fail 进 Progress；visible / interact 进 Interaction；其余进 Other。一局只报一次结果。名字里不能有 / 和 ^。
// first：每份存档每天第一次开始 / 第一次过关（重玩不报），按存档算每天走到多少人。level 是每局都报。
// try：这份存档这一天第几次开始（try-1 … try-4+），看没过关的人重玩几次、第几次放弃（2026-12-07 加）
// after：结算 / 被抓页 level-N-win|short|caught 的 shown，和 next / again / menu / revive（复活成功才记，double、buy、shop、unlock-all 只记不算决定）
// reward-result：激励视频 watched / incomplete / unavailable，发奖成功另记 granted。点击仍记 rewarded 的 interact。
// caught-why：late / early / saw / no-cue / no-look（见 game.js caughtWhy）
// 2026-12-07 第 2–5 天的课去掉了（让玩家自己摸索），改加这几个：
// meet：每份存档和保洁 / HR / 同事 / 停电的前 5 次见面怎么应对的，what = cleaner-1 … dark-5（见 game.js tripEnd）
// looks：每局结束时每个方向看了几次（0 / 1-2 / 3-5 / 6-10 / 11+）；first-look：这一天第一次玩时，每个方向第几秒第一次看（never = 整局没看）
// caught-at：第几秒被抓；quit：玩到一半从暂停回日历，第几秒
// 2026-12-08：clutch / level-N-谁：千钧一发 saved 救回来了、missed 没反应；dare / level-N：这一局在 ×2、×3 时拿着手机一共几秒（敢不敢贪）
import { measure } from './platform.js';

const WHO = { boss: 'boss', hr: 'hr', juan: 'coworker', cleaner: 'cleaner', dark: 'dark' };
// 第一天教学每一步的名字；没列的是等待，不报。3b / 5b：切回工作后等老板转身（1.1 加）
const STEPS = {
  '1:start': 'day1-1-tap', '1:peek': 'day1-2-look', '1:switch': 'day1-3-work', '1:inspect': 'day1-3b-wait', '1:resume': 'day1-4-back',
  '1:dodge': 'day1-5-shadow', '1:inspect2': 'day1-5b-wait', '1:resume2': 'day1-6-back',
};
const secs = t => (t < 5 ? '0-5s' : t < 15 ? '5-15s' : t < 30 ? '15-30s' : t < 60 ? '30-60s' : '60s+');
const times = n => (n === 0 ? '0' : n <= 2 ? '1-2' : n <= 5 ? '3-5' : n <= 10 ? '6-10' : '11+');
// 这一局每个方向看了几次；这一天第一次玩，再报每个方向第几秒第一次看
function looks() {
  const g = run.g, s = g.stats;
  measure('dare', 'level-' + run.level, secs(s.dareT || 0));
  g.lv.peeks.forEach(dir => {
    measure('looks', 'level-' + run.level + '-' + dir, times(s.looks[dir] || 0));
    if (run.tryNo === 1) measure('first-look', 'level-' + run.level + '-' + dir, s.firstLook[dir] == null ? 'never' : secs(s.firstLook[dir]));
  });
}
let run = null;      // 这一局：{ g, level, started, ended, step, hinted, shown }
let shown = '';      // 上次报过“看得到”的页面，避免每帧重复

// 这一局的结果：complete / fail，只报一次
function end(action) {
  if (!run || !run.started || run.ended) return;
  run.ended = true;
  measure('level', run.level, action);
  looks();
}
export const track = {
  // 新的一局。上一局被叫走后没继续 = 失败
  // first：这份存档第一次开始这一天；onFirst 在真正开始玩时回调（存档记下）
  // tryNo：这份存档这一天第几次开始（真正开始玩时报 try / level-N / try-1…try-4+，再回调 onTry 记进存档）
  begin(g, first = false, onFirst = null, tryNo = 0, onTry = null) {
    track.leave();
    run = { g, level: String(g.lv.day), started: false, ended: false, step: null, hinted: false, first, onFirst, tryNo, onTry };
    shown = '';
  },
  // 离开这一局：被抓后没继续 = 失败；还在玩（暂停里回日历、重上教学）= 中途退出，不算成败
  leave() {
    if (!run) return;
    if (run.g.state === 'caught') end('fail');
    else if (run.g.state === 'play' && run.started && !run.ended) { run.ended = true; measure('quit', 'level-' + run.level, secs(run.g.t)); looks(); }
  },
  result(win, stars, firstClear = false) {
    end(win ? 'complete' : 'fail');
    if (firstClear && run) measure('first', run.level, 'complete');
    if (win && run) measure('stars', 'level-' + run.level, stars + '-stars');
  },
  caught(by) {
    if (!run) return;
    measure('caught', WHO[by] || by, 'level-' + run.level);
    const why = run.g.caught && run.g.caught.why;
    measure('caught-why', WHO[by] || by, why || 'other');
    measure('caught-at', 'level-' + run.level, secs(run.g.t));
    if (run.g.reviveUsed) end('fail');
  },
  // 结算页 / 被抓页出现：outcome = win | short（分不够）| caught。同一页只报一次 shown
  shown(outcome) {
    if (!run) return;
    const tag = 'level-' + run.level + '-' + outcome;
    if (run.afterTag === tag) return;
    run.afterTag = tag; run.afterDone = false;
    measure('after', tag, 'shown');
  },
  // 在这页上点了什么。final（next / again / menu / revive）只报第一下：shown 减去 final 的总数 = 看完直接关掉的人
  // 非 final（double / buy / shop / unlock-all）照报，但不算做了决定
  chose(action, final) {
    if (!run || !run.afterTag || run.afterDone) return;
    measure('after', run.afterTag, action);
    if (!final) return;
    run.afterDone = true;
    if (action === 'revive') run.afterTag = null;   // 继续玩：之后再被抓或结算，算新的一页
  },
  // 和某个人第 n 次见面（每份存档只报前几次，app.js 计数）
  clutch(who, action) { if (run) measure('clutch', 'level-' + run.level + '-' + (WHO[who] || who), action); },
  meet(who, n, action) { measure('meet', (WHO[who] || who) + '-' + n, action); },
  star(n) { if (n === 1) measure('milestone', 'first-star', 'reached'); },
  event(category, what, action) { measure(category, what, action); },
  interact(category, what) { measure(category, what, 'interact'); },
  // 某个页面的按钮露出来了，同一次只报一次
  see(key, list) { if (shown === key) return; shown = key; list.forEach(([c, w]) => measure(c, w, 'visible')); },
  // SDK 可能比结算页晚就绪，等实际画出激励按钮再记曝光。
  rewardVisible(buttons) {
    if (!run?.afterTag || run.rewardShown === run.afterTag) return;
    const button = buttons.find(b => b.id === 'revive' || b.id === 'doubleCoins');
    if (!button) return;
    run.rewardShown = run.afterTag;
    measure('rewarded', button.id, 'visible');
  },
  // 每帧：开始玩、教学走到哪一步。步骤按 g.tutTrail 流水报：同一帧里一闪而过的步骤记 skipped（进"其他事件"），不进进度漏斗
  frame(playing, teaching) {
    if (!run) return;
    const g = run.g;
    if (playing && !run.started) {
      run.started = true;
      measure('level', run.level, 'start');
      if (run.first) { measure('first', run.level, 'start'); run.first = false; if (run.onFirst) run.onFirst(); }
      if (run.tryNo) { measure('try', 'level-' + run.level, 'try-' + (run.tryNo >= 4 ? '4+' : run.tryNo)); if (run.onTry) run.onTry(); }
      if (g.lv.activities.length > 1) measure('activity', g.act.id, 'selected');
    }
    const trail = g.tutTrail.splice(0);
    if (!teaching) return;
    if (run.step === '1:dodge' && g.tutCur === '1:dodge' && g.hint) run.hinted = true;
    trail.forEach((raw, i) => {
      if (raw === run.step) return;
      const prev = run.step, last = i === trail.length - 1;
      if (prev && STEPS[prev] && run.shown && g.state === 'play') {
        measure('tutorial', STEPS[prev], 'complete');
        if (prev === '1:dodge') measure('dodge', 'first-shadow', run.hinted ? 'after-hint' : 'by-self');   // 最关键：没提示就自己躲了
      }
      run.step = raw; run.shown = last;
      if (!STEPS[raw]) return;
      if (last) measure('tutorial', STEPS[raw], 'start');
      else {
        measure('tutorial', STEPS[raw], 'skipped');
        if (raw === '1:dodge') measure('dodge', 'first-shadow', 'before-shadow');   // 影子出来前就已经切回工作了
      }
    });
  },
};
