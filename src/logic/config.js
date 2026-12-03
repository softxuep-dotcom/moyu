// 熬到六点 —— 数值配置（对应设计文档第 3–5 节）
// 改数值只改这里，不要写死在逻辑里。

import { t, num } from '../text/index.js';

export const CONFIG = {
  W: 750,                 // 设计分辨率
  H: 1334,
  DAY_SECONDS: 120,       // 现实 120 秒 = 游戏内 14:00–18:00；某一天要短一点就在那一关写 seconds
  START_MINUTES: 14 * 60,
  GAME_MINUTES: 240,
  TO_PHONE_TIME: 0.5,     // 工作 → 休息：掏手机
  INSPECT_TIME: 3,        // 老板在桌前检查多久
  RETURN_STEP_MULT: 0.7,  // 返回时每步用时倍率
  STEP_JITTER: 0.4,       // 每步用时随机 ±
  CLOSE_CALL_WINDOW: 1.0, // 收好手机后不到这么多秒老板就到了，算"险些被抓"
  COIN_CLEAR: 20,
  COIN_3STAR: 10,
  NEAR_SHADOW: 0.3,       // 每有一个人在走廊近处，阴影加这么多
  DESK_SHADOW: 0.55,      // 有人站在桌前，阴影加这么多
  MAX_SHADOW: 0.75,
  RESUME_COUNTDOWN: 3,
  REFLECT_NEAR: 0.38,     // HR 走到身后近处时，手机屏幕上反光人影的浓度
  REFLECT_DESK: 0.55,     // HR 站在身后检查时的反光浓度
  DARK_FLICKER: 0.6,      // 刚停电时闪几下的时间
  SHOW_RANK: false,       // 战绩榜入口先关着，等接入微信世界榜（总放松币）再开；成绩照常记录
};

// 三种休息方式（用户 2026-12-03 定的规则，改之前先看设计文档 3.4）
// 共同点：手机在手、眼睛看着手机时才涨分；抬头、工作、掏手机、收手机时都不涨
export const ACTIVITIES = {
  video: {   // 按一下（点或上滑）涨一次，没有上限；不按不涨
    id: 'video', name: t('act.video'), input: 'tap', perTap: 0.22,
    showMax: 3,       // 画面每秒最多换几条（换太快刺眼），分数照样每下都算
    retract: 0.3,
    hint: t('act.video.hint'), desc: t('act.video.desc'),
  },
  novel: {   // 自动涨；点一下只是提前翻页，不加分
    id: 'novel', name: t('act.novel'), input: 'auto', rate: 0.95,
    pageTime: 5,
    retract: 0.15,
    hint: null, desc: t('act.novel.desc'),
  },
  game: {    // 按住满 roundTime 秒立刻到账 roundGain，接着打下一局；没打满就中断，这一局白打，已到账的不扣
    id: 'game', name: t('act.game'), input: 'hold', roundTime: 3, roundGain: 4.5,
    retract: 0.4,
    hint: t('act.game.hint', { s: 3, n: num(4.5, 1) }), desc: t('act.game.desc', { s: 3 }),
  },
};

// 短视频内容（P1 的占位）
export const VIDEOS = [
  { title: t('video.1'), color: '#F2B880' },
  { title: t('video.2'), color: '#F5D27A' },
  { title: t('video.3'), color: '#A8D5BA' },
  { title: t('video.4'), color: '#F4A6A0' },
  { title: t('video.5'), color: '#B9A7E8' },
  { title: t('video.6'), color: '#9FD3E6' },
];

export const LEVELS = [
  {
    day: 1, name: t('day.1'), seconds: 90, stars: [28, 48, 62],
    boss: { interval: [14, 19], step: 2.3, nearMin: 1.4, fake: 0, firstDelay: 5 },
    cleaner: null, juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'boss',
    intro: t('intro.1'),
  },
  {
    day: 2, name: t('day.2'), seconds: 105, stars: [40, 58, 72],
    boss: { interval: [15, 21], step: 2.0, nearMin: 1.2, fake: 0, firstDelay: 22 },
    cleaner: { interval: [13, 19], step: 2.0, mop: 4, firstDelay: 4 },
    juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'cleaner',
    intro: t('intro.2'),
  },
  {
    day: 3, name: t('day.3'), stars: [45, 54, 61],
    boss: { interval: [14, 19], step: 1.9, nearMin: 1.1, fake: 0.08, firstDelay: 20 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 12 },
    juan: { interval: [15, 22], squint: 3, stare: 4, firstDelay: 8 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side'],
    newRoute: 'juan',
    intro: t('intro.3'),
  },
  {
    // 从周三起老板会假动作：走到一半转身回去
    day: 4, name: t('day.4'), stars: [43, 50, 56],
    boss: { interval: [14, 19], step: 1.8, nearMin: 1.0, fake: 0.15, firstDelay: 18 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 10 },
    juan: { interval: [15, 22], squint: 3, stare: 3.5, firstDelay: 16 },
    hr: { interval: [24, 33], step: 2.4, nearMin: 1.1, firstDelay: 6 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side', 'back'],
    newRoute: 'hr',
    intro: t('intro.4'),
  },
  {
    // dark：每天停电一次，第 at 秒开始，停 dur 秒。停电时桌上没有影子，只能主动看前方
    day: 5, name: t('day.5'), stars: [44, 50, 55],
    boss: { interval: [12, 16], step: 1.6, nearMin: 0.95, fake: 0.2, firstDelay: 10 },
    cleaner: { interval: [16, 23], step: 2.0, mop: 4, firstDelay: 8 },
    juan: { interval: [14, 21], squint: 2.5, stare: 3.5, firstDelay: 18 },
    hr: { interval: [26, 36], step: 2.4, nearMin: 1.1, firstDelay: 30 },
    dark: { at: 20, dur: 45 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: t('intro.5'),
  },
  {
    day: 6, name: t('day.6'), stars: [44, 51, 58],
    boss: { interval: [12, 16], step: 1.6, nearMin: 0.95, fake: 0.25, firstDelay: 10 },
    cleaner: { interval: [15, 22], step: 1.8, mop: 4, firstDelay: 6 },
    juan: { interval: [13, 19], squint: 2.5, stare: 3, firstDelay: 12 },
    hr: { interval: [22, 30], step: 2.2, nearMin: 1.0, firstDelay: 16 },
    dark: { at: 20, dur: 45 },
    activities: ['video', 'novel', 'game'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: t('intro.6'),
  },
];

// ---------- 第 7 天以后：照规律生成 ----------
// 以周六为底，所有事件都在。四个加难项：老板更常出来、同事更常看你、HR 更常来、停电更久。
// 15 天一轮：先各加一项（第 7–10 天），再两项组合（6 天）、三项组合（4 天）、四项全上（1 天）。
// 第 r 轮里，当天点名的项用第 r 档，没点名的用第 r-1 档，所以下一轮整体比上一轮难。2 轮共 30 天，最后一天是第 36 天。
export const MODS = {
  boss: { name: t('mod.boss'), tag: t('modtag.boss') },
  juan: { name: t('mod.juan'), tag: t('modtag.juan') },
  hr: { name: t('mod.hr'), tag: t('modtag.hr') },
  dark: { name: t('mod.dark'), tag: t('modtag.dark') },
};
const CYCLE = [
  ['boss'], ['juan'], ['hr'], ['dark'],
  ['boss', 'juan'], ['boss', 'hr'], ['boss', 'dark'], ['juan', 'hr'], ['juan', 'dark'], ['hr', 'dark'],
  ['boss', 'juan', 'hr'], ['boss', 'juan', 'dark'], ['boss', 'hr', 'dark'], ['juan', 'hr', 'dark'],
  ['boss', 'juan', 'hr', 'dark'],
];
const ROUNDS = 2;
const GRADE = [0, 0.45, 1];                                  // 每一档走到"最难"的比例：两档都要看得出变化
const DARK_DUR = [45, 75, 100];          // 停电各档的秒数
const HARDEST = { boss: [6.5, 9], juan: [10, 13], hr: [11, 15] }; // 最难一档的间隔（秒）
const mix = (a, b, k) => Math.round((a + (b - a) * k) * 10) / 10;
function makeDay(round, mods, day) {
  const base = LEVELS[5], grade = {};
  Object.keys(MODS).forEach(k => { grade[k] = round - (mods.includes(k) ? 0 : 1); });
  const harder = who => Object.assign({}, base[who], { interval: base[who].interval.map((v, i) => mix(v, HARDEST[who][i], GRADE[grade[who]])) });
  return Object.assign({}, base, {
    day, name: t('day.n', { n: day }), round, mods, grade,
    boss: harder('boss'), juan: harder('juan'), hr: harder('hr'),
    dark: { at: 20, dur: DARK_DUR[grade.dark] },
    newRoute: null,
    intro: t('intro.n', { n: DARK_DUR[grade.dark] }),
    stars: dayStars(grade),
  });
}
// 过关线跟着难度降：按模拟拟合后故意少降一些，让过关率逐步下降；改难度后要重新看 npm run sim
function dayStars(grade) {
  const b = GRADE[grade.boss], j = GRADE[grade.juan], h = GRADE[grade.hr], d = (DARK_DUR[grade.dark] - DARK_DUR[0]) / 55;
  return [
    43 - 0.2 * b - 5.8 * j - 1.2 * h - 1.6 * d,
    50 - 1.8 * b - 5.2 * j - 1.2 * h - 2.2 * d,
    57 - 3.6 * b - 4.8 * j - 1.8 * h - 3.8 * d,
  ].map(Math.round);
}
for (let r = 1; r <= ROUNDS; r++) CYCLE.forEach(mods => LEVELS.push(makeDay(r, mods, LEVELS.length + 1)));

LEVELS.forEach(lv => { lv.target = lv.stars[0]; });

export const DAYS_PER_PAGE = 6;
