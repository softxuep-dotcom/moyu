// 熬到六点 —— 数值配置（对应设计文档第 3–5 节）
// 改数值只改这里，不要写死在逻辑里。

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

export const ACTIVITIES = {
  video: {
    id: 'video', name: '刷短视频', input: 'swipe', hint: '上滑手机屏幕，刷下一条',
    freshTime: 3, freshRate: 1.0, staleRate: 0.3,
    retract: 0.3,
    desc: '涨得快，要不停上滑',
  },
  novel: {
    id: 'novel', name: '看小说', input: 'tap', hint: '点击手机屏幕翻页',
    freshTime: 5, freshRate: 0.95, staleRate: 0.25,
    retract: 0.15,
    desc: '慢一点，收手最快',
  },
  game: {
    id: 'game', name: '打小游戏', input: 'hold', hint: '按住手机屏幕玩',
    freshTime: 0, freshRate: 1.1, staleRate: 0,   // 按住时 1.1/秒，松手不涨
    retract: 0.65, // 最快，但收手最慢
    desc: '最快，但收手最慢',
  },
};

// 短视频内容（P1 的占位）
export const VIDEOS = [
  { title: '橘猫把杯子\n推下桌', color: '#F2B880' },
  { title: '一碗冒热气\n的面', color: '#F5D27A' },
  { title: '戴墨镜的\n柴犬', color: '#A8D5BA' },
  { title: '海边日落', color: '#F4A6A0' },
  { title: '跳舞的小人', color: '#B9A7E8' },
  { title: '切彩色肥皂', color: '#9FD3E6' },
];

export const LEVELS = [
  {
    day: 1, name: '周一', seconds: 90, stars: [28, 48, 62],
    boss: { interval: [14, 19], step: 2.3, nearMin: 1.4, fake: 0, firstDelay: 5 },
    cleaner: null, juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'boss',
    intro: '老板会从办公室出来找人开会。\n他走到你桌前时，你在忙就不会打扰你，\n拿着手机就会被拉去开会，休息结束。',
  },
  {
    day: 2, name: '周二', seconds: 105, stars: [40, 58, 72],
    boss: { interval: [15, 21], step: 2.0, nearMin: 1.2, fake: 0, firstDelay: 22 },
    cleaner: { interval: [13, 19], step: 2.0, mop: 4, firstDelay: 4 },
    juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'cleaner',
    intro: '保洁阿姨也会走到走廊近处，影子和老板一模一样。\n但她不会来找你开会。先看一眼再决定。',
  },
  {
    day: 3, name: '周三', stars: [45, 54, 61],
    boss: { interval: [14, 19], step: 1.9, nearMin: 1.1, fake: 0.08, firstDelay: 20 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 12 },
    juan: { interval: [15, 22], squint: 3, stare: 4, firstDelay: 8 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side'],
    newRoute: 'juan',
    intro: '热心同事就坐在你右边，会随机看过来，没有任何提示。\n他先斜眼，再盯着你；看完时你手里还拿着手机，\n就会请你去帮忙。按住「看旁边」才能发现。',
  },
  {
    // 从周三起老板会假动作：走到一半转身回去
    day: 4, name: '周四', stars: [43, 50, 56],
    boss: { interval: [14, 19], step: 1.8, nearMin: 1.0, fake: 0.15, firstDelay: 18 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 10 },
    juan: { interval: [15, 22], squint: 3, stare: 3.5, firstDelay: 16 },
    hr: { interval: [24, 33], step: 2.4, nearMin: 1.1, firstDelay: 6 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side', 'back'],
    newRoute: 'hr',
    intro: 'HR 会从你身后的后门进来，找人填表。\n她没有影子，走近时手机屏幕上有一点反光，\n要按住「看身后」才看得清。',
  },
  {
    // dark：每天停电一次，第 at 秒开始，停 dur 秒。停电时桌上没有影子，只能主动看前方
    day: 5, name: '周五', stars: [44, 50, 55],
    boss: { interval: [12, 16], step: 1.6, nearMin: 0.95, fake: 0.2, firstDelay: 10 },
    cleaner: { interval: [16, 23], step: 2.0, mop: 4, firstDelay: 8 },
    juan: { interval: [14, 21], squint: 2.5, stare: 3.5, firstDelay: 18 },
    hr: { interval: [26, 36], step: 2.4, nearMin: 1.1, firstDelay: 30 },
    dark: { at: 20, dur: 45 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: '今天会停电：第 20 秒开始，停 45 秒。\n停电时桌上看不到影子，谁来了都不知道，\n只能自己按住「看前方」。',
  },
  {
    day: 6, name: '周六', stars: [44, 51, 58],
    boss: { interval: [12, 16], step: 1.6, nearMin: 0.95, fake: 0.25, firstDelay: 10 },
    cleaner: { interval: [15, 22], step: 1.8, mop: 4, firstDelay: 6 },
    juan: { interval: [13, 19], squint: 2.5, stare: 3, firstDelay: 12 },
    hr: { interval: [22, 30], step: 2.2, nearMin: 1.0, firstDelay: 16 },
    dark: { at: 20, dur: 45 },
    activities: ['video', 'novel', 'game'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: '周六值班，大家都在，第 20 秒也会停电 45 秒。\n新的休息方式「打小游戏」：按住就涨，涨得最快，\n但收手最慢。',
  },
];

// ---------- 第 7 天以后：照规律生成 ----------
// 以周六为底，所有事件都在。四个加难项：老板更常出来、同事更常看你、HR 更常来、停电更久。
// 15 天一轮：先各加一项（第 7–10 天），再两项组合（6 天）、三项组合（4 天）、四项全上（1 天）。
// 第 r 轮里，当天点名的项用第 r 档，没点名的用第 r-1 档，所以下一轮整体比上一轮难。2 轮共 30 天，最后一天是第 36 天。
export const MODS = {
  boss: { name: '老板', tag: '老板更常出来' },
  juan: { name: '同事', tag: '同事更常看你' },
  hr: { name: 'HR', tag: 'HR 更常来' },
  dark: { name: '停电', tag: '停电更久' },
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
    day, name: '第 ' + day + ' 天', round, mods, grade,
    boss: harder('boss'), juan: harder('juan'), hr: harder('hr'),
    dark: { at: 20, dur: DARK_DUR[grade.dark] },
    newRoute: null,
    intro: '第 20 秒停电，停 ' + DARK_DUR[grade.dark] + ' 秒',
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
