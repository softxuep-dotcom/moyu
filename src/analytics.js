// Poki 埋点（developers.poki.com/guide/game-events）。其他平台 measure() 什么都不做。
// 规则：start / complete / fail 进 Progress；visible / interact 进 Interaction；其余进 Other。一局只报一次结果。名字里不能有 / 和 ^。
// first：每份存档每天第一次开始 / 第一次过关（重玩不报），按存档算每天走到多少人。level 是每局都报。
// caught-why：late / early / saw / no-cue / no-look（见 game.js caughtWhy）；judge：cleaner-lesson-boss、cleaner-2（app.js 转报）
import { measure } from './platform.js';

const WHO = { boss: 'boss', hr: 'hr', juan: 'coworker' };
// 教学每一步的名字；没列的是等待，不报。3b / 5b：切回工作后等老板转身（1.1 加）
const STEPS = {
  '1:start': 'day1-1-tap', '1:peek': 'day1-2-look', '1:switch': 'day1-3-work', '1:inspect': 'day1-3b-wait', '1:resume': 'day1-4-back',
  '1:dodge': 'day1-5-shadow', '1:inspect2': 'day1-5b-wait', '1:resume2': 'day1-6-back',
  // 第二天起按人起名（1.1 换了出场顺序：第二天 HR、第三天保洁、第四天同事）
  // 保洁（1.1 第三天，无字课）：1 看前方 · 1b 先躲了 · 2 认人 · 3 接着玩 · 4 她走了 · 5 老板来了 · 5b 看到老板
  '2:peek': 'cleaner-1-look', '2:dodged': 'cleaner-1b-dodged', '2:see': 'cleaner-2-see', '2:carry': 'cleaner-3-carry-on', '2:leave': 'cleaner-4-gone',
  '2:boss': 'cleaner-5-boss', '2:boss-seen': 'cleaner-5b-work',
  '3:peek': 'coworker-1-look', '3:switch': 'coworker-2-work',
  '4:peek': 'hr-1-look', '4:switch': 'hr-2-work', '5:peek': 'dark-1-look', '5:release': 'dark-2-carry-on',
};
let run = null;      // 这一局：{ g, level, started, ended, step, hinted, shown }
let shown = '';      // 上次报过“看得到”的页面，避免每帧重复

// 这一局的结果：complete / fail，只报一次
function end(action) {
  if (!run || !run.started || run.ended) return;
  run.ended = true;
  measure('level', run.level, action);
}
export const track = {
  // 新的一局。上一局被叫走后没继续 = 失败
  // first：这份存档第一次开始这一天；onFirst 在真正开始玩时回调（存档记下）
  begin(g, first = false, onFirst = null) {
    track.leave();
    run = { g, level: String(g.lv.day), started: false, ended: false, step: null, hinted: false, first, onFirst };
    shown = '';
  },
  leave() { if (run && run.g.state === 'caught') end('fail'); },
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
    if (run.g.reviveUsed) end('fail');
  },
  star(n) { if (n === 1) measure('milestone', 'first-star', 'reached'); },
  event(category, what, action) { measure(category, what, action); },
  interact(category, what) { measure(category, what, 'interact'); },
  // 某个页面的按钮露出来了，同一次只报一次
  see(key, list) { if (shown === key) return; shown = key; list.forEach(([c, w]) => measure(c, w, 'visible')); },
  // 每帧：开始玩、教学走到哪一步。步骤按 g.tutTrail 流水报：同一帧里一闪而过的步骤记 skipped（进"其他事件"），不进进度漏斗
  frame(playing, teaching) {
    if (!run) return;
    const g = run.g;
    if (playing && !run.started) {
      run.started = true;
      measure('level', run.level, 'start');
      if (run.first) { measure('first', run.level, 'start'); run.first = false; if (run.onFirst) run.onFirst(); }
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
