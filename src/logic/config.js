import { teaDays } from './decor.js';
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
  TAP_MAX: 0.25,          // 按「看」不到这么久就松手，算轻点
  TAP_LOOK: 0.9,          // 轻点一次看这么久（再点手机或「切回工作」提前结束）
  TUT_INSPECT: 2,         // 第一天教学：缩短检查和第一次离开工位的时间
  TUT_RETURN_DELAY: 3.5,  // 第一次重新拿手机，等这么久老板再次出门，走两步后约第 9 秒投下影子
  CLEANER_BONUS: 2,       // 第二天认出保洁，继续拿着手机等她经过，奖励一次
  TUT_SLOW: 0.35,         // 第一天第二次出影子：时间放慢到这么多
  TUT_WAIT: 1.5,          // 先让玩家自己试，这么久没反应才伸手提示
  TAP_LOOK_TUT: 2.5,      // 教学暂停时轻点，留时间看完提示
  INSPECT_TIME: 3,        // 老板在桌前检查多久
  RETURN_STEP_MULT: 0.7,  // 返回时每步用时倍率
  STEP_JITTER: 0.4,       // 每步用时随机 ±
  SHUFFLE_FROM: 3,        // 从第几天起，不上课的局开场随机（谁先出门、几点停电）
  SHUFFLE_MIN: 4,         // 随机后最早第几秒出门
  DARK_AT: [12, 40],      // 随机后停电从第几秒开始（还要留够停电时长）
  CLOSE_CALL_WINDOW: 1.0, // 收好手机后不到这么多秒老板就到了，算"险些被抓"
  COIN_CLEAR: 20,
  COIN_3STAR: 10,
  UNLOCK_ALL_PRICE: 230,  // "解锁全部关卡"的价格（结算页右上角"终极挑战"）。每过一天约挣 23 个休息币，230 ≈ 攒 10 天（用户 2026-12-07 从 300 下调）
  SECRET_TAPS: 12,        // 日历页左上角连点几下直接解锁全部（测试、审核用），两下之间不能超过 1.5 秒
  NEAR_SHADOW: [0.15, 0.5], // 每有一个人在走廊近处，阴影加这么多：刚走到近处浅，越走越近越深（2026-12-08 用户要的，原来一直是 0.3）
  DESK_SHADOW: 0.55,      // 有人站在桌前，阴影加这么多
  MAX_SHADOW: 0.75,
  RESUME_COUNTDOWN: 3,
  OPENING: 2,             // 开局在画面上方亮出今天的主角，几秒后消失（不停表）
  REFLECT_NEAR: [0.4, 0.75], // HR 走到身后近处时，手机屏幕上反光人影的浓度，和影子一样越走越深（1.1 加深并加白边，原来 0.38 / 0.55、没有白边，几乎认不出；12-08 前一直是 0.6）
  // 人走到近处后有时停一下（影子停在那个深度，有时还往回退一点再过来）：老板、保洁、HR 都一样，免得看影子深浅就能掐秒、也认不出是谁。第一天上课时不停
  STALL_P: 0.4, STALL: [0.8, 2.2], STALL_BACK: 0.5,   // 停的概率、停多久、停的时候往回退的概率
  // 老板、HR 出了门不一定直接过来（2026-12-08 用户要的）：在门口 / 走廊远处每走完一步抽一次，每趟最多折腾 max 次。第一天上课、冲刺时不折腾
  // look 站住东张西望 lookT 秒 · home 直接回去 · back 往回退一步再过来；retreat：走到近处后中途退回走廊远处（影子没了，过一会儿又出来）
  WANDER: { look: 0.28, lookT: [1.0, 2.6], home: 0.12, back: 0.12, retreat: 0.18, max: 2 },
  // 老板多出来（2026-12-08 用户："让老板多出来"）：两趟之间的间隔乘 BOSS_GAP；出了门没走到近处就回去的，BOSS_AGAIN 秒后又出来
  BOSS_GAP: 0.7, BOSS_AGAIN: [2, 5],
  // 老板往回走时不一定走远（2026-12-08 用户）：每退一步抽一次，turn 转身又过来（回马枪）、linger 站住张望 lingerT 秒（之后 lingerBack 的概率折回来）；
  // again：回到屋里后这么大概率 BOSS_AGAIN 秒就又出来。每趟最多一次 max。第一天上课、冲刺时没有
  BOSS_MIND: { turn: 0.15, linger: 0.2, lingerT: [1.5, 3], lingerBack: 0.5, again: 0.25, max: 1 },
  // 胆量倍率（2026-12-08 用户定做）：看得见的危险越大，拿着手机涨得越快。只看影子和反光：同事没有预兆、停电没有影子，都不加
  DARE_DARK: 0.6,         // 影子 / 反光深过这一段的 6 成（或者同时两个人）算 ×3，否则 ×2
  // 千钧一发：老板 / HR 离走到桌前、同事离看完不到 CLUTCH_LEAD 秒，手机还在手上，时间慢到 CLUTCH_SLOW（现实约 1.5 秒）。这时切回工作直接收好，奖励 CLUTCH_BONUS
  CLUTCH_LEAD: 0.3, CLUTCH_SLOW: 0.2, CLUTCH_MAX: 1, CLUTCH_BONUS: 3,
  RUSH_SECS: 10, RUSH_MULT: 3,   // 下班前 10 秒：所有人回去、不会被抓，拿着手机 ×3
  REFLECT_DESK: 0.85,     // HR 站在身后检查时的反光浓度
  DARK_FLICKER: 0.6,      // 刚停电时闪几下的时间
  SHOW_RANK: false,       // 战绩榜入口先关着，等接入微信世界榜（总放松币）再开；成绩照常记录
};

// 电脑键盘：左手一组，键挨着（2026-12-07 用户要求，原来显示的是方向键 + 空格，两只手离得远）。
// 每项第一个键是画面上显示的，后面的也能用（方向键留给习惯的人）
export const KEYS = {
  front: ['KeyW', 'ArrowUp'], side: ['KeyD', 'ArrowRight'], back: ['KeyS', 'ArrowDown', 'KeyA', 'ArrowLeft'],
  toggle: ['Space'], phone: ['KeyE', 'KeyF', 'Enter'], pause: ['Escape', 'KeyP'],
};
export const KEY_LABEL = { front: 'W', side: 'D', back: 'S', phone: 'E', pause: 'Esc' };   // 空格按语言写（keys.space）

// 两种休息方式（用户定的规则，改之前先看设计文档 3.4；看小说 2026-12-04 已移除）
// 共同点：手机在手、眼睛看着手机时才涨分；抬头、工作、掏手机、收手机时都不涨
export const ACTIVITIES = {
  video: {   // 拿着手机看就自动涨 perSec/秒；再点一下（点或上滑）额外 +perTap，没有上限（2026-12-07 用户定，原来是每下 0.22、不按不涨）
    id: 'video', name: t('act.video'), input: 'tap', perSec: 0.3, perTap: 0.05,
    showMax: 3,       // 画面每秒最多换几条（换太快刺眼），分数照样每下都算
    retract: 0.3,
    hint: t('act.video.hint'), desc: t('act.video.desc'),
  },
  game: {    // 和刷视频一样拿着就涨 perSec/秒；再按住满 roundTime 秒额外 +roundGain，没打满就中断，这一局白打（2026-12-07 用户定，原来没有自动涨、每局 +4.5；没被抓时比刷视频分高、但按住时不能抬头，被抓更多）
    id: 'game', name: t('act.game'), input: 'hold', perSec: 0.3, roundTime: 3, roundGain: 0.9,
    retract: 0.4,
    hint: t('act.game.hint', { s: 3, n: num(0.9, 1) }), desc: t('act.game.desc', { s: 3 }),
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

// 过关线（2026-12-04 按 Poki 1.0 数据重定）：真人点得比机器人慢。不被抓的前提下，
// 每秒点 2 下大多能拿 1 星、2.5 下拿 2 星、3 下拿 3 星（模拟：1 星 ≈ 2 下的 p25，2、3 星 ≈ 2.5、3 下的中位数）。难度留给躲人，不靠拼手速
export const LEVELS = [
  {
    // 新手关：短、低目标，老板走得慢、只来两次（第一次教开门，第二次教影子）
    day: 1, name: t('day.1'), seconds: 45, stars: [6, 14, 22], lesson: 1,
    boss: { interval: [10, 13], step: 2.8, nearMin: 2.4, fake: 0, firstDelay: 1 },
    cleaner: null, juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'boss',
    intro: t('intro.1'),
  },
  // 1.1 起出场顺序：老板 → HR → 保洁 → 同事 → 停电（原来是保洁、同事、HR）。
  // 同事最难（没有预兆），放后面；HR 的预兆在手机上，玩家本来就盯着；保洁等玩家被吓过两轮再教"先看一眼"。
  // lesson：这一天第一次见谁（1 老板 2 保洁 3 同事 4 HR 5 停电），和第几天不再一一对应。
  // 2026-12-07 起只有老板（1）上课，其余不上课、开局缩进对应的"看"按钮，让玩家自己摸索；这一天第一次玩不打乱出场顺序
  // 2026-12-07 看了 Poki 1.1 数据（文档 5.2e-2）：HR 放第二天，线降到 28 过关率反而更低（被抓多），
  // 换回保洁第二天（90 秒），HR 挪到第三天
  {
    day: 2, name: t('day.2'), seconds: 90, stars: [16, 22, 28], lesson: 2,
    boss: { interval: [15, 21], step: 2.0, nearMin: 1.2, fake: 0, firstDelay: 20 },
    cleaner: { interval: [13, 19], step: 2.0, mop: 4, firstDelay: 4 },
    juan: null, hr: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'cleaner',
    intro: t('intro.cleaner'),
  },
  {
    // 从周三起老板会假动作：走到一半转身回去
    day: 3, name: t('day.3'), stars: [20, 27, 33], lesson: 4,
    boss: { interval: [14, 19], step: 1.9, nearMin: 1.1, fake: 0.08, firstDelay: 22 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 30 },   // 保洁晚点出门，不挤 HR 那一课
    juan: null,
    hr: { interval: [24, 33], step: 2.8, nearMin: 1.6, firstDelay: 6 },   // 第一次见 HR：比后面几天慢，反光在屏幕上多留一会儿
    activities: ['video'],
    peeks: ['front', 'back'],
    newRoute: 'hr',
    intro: t('intro.hr'),
  },
  {
    day: 4, name: t('day.4'), stars: [22, 29, 34], lesson: 3,
    boss: { interval: [14, 19], step: 1.8, nearMin: 1.0, fake: 0.15, firstDelay: 18 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 14 },
    juan: { interval: [15, 22], squint: 3, stare: 4, firstDelay: 8 },
    hr: { interval: [24, 33], step: 2.4, nearMin: 1.1, firstDelay: 30 },
    activities: ['video'],
    peeks: ['front', 'side', 'back'],
    newRoute: 'juan',
    intro: t('intro.juan'),
  },
  {
    // dark：每天停电一次，第 at 秒开始，停 dur 秒。停电时桌上没有影子，只能主动看前方
    day: 5, name: t('day.5'), stars: [21, 28, 34], lesson: 5,
    boss: { interval: [12, 16], step: 1.6, nearMin: 0.95, fake: 0.2, firstDelay: 10 },
    cleaner: { interval: [16, 23], step: 2.0, mop: 4, firstDelay: 8 },
    juan: { interval: [14, 21], squint: 2.5, stare: 3.5, firstDelay: 18 },
    hr: { interval: [26, 36], step: 2.4, nearMin: 1.1, firstDelay: 30 },
    dark: { at: 20, dur: 45 },
    activities: ['video'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: t('intro.5'),
  },
  {
    day: 6, name: t('day.6'), stars: [21, 28, 34],
    boss: { interval: [12, 16], step: 1.6, nearMin: 0.95, fake: 0.25, firstDelay: 10 },
    cleaner: { interval: [15, 22], step: 1.8, mop: 4, firstDelay: 6 },
    juan: { interval: [13, 19], squint: 2.5, stare: 3, firstDelay: 12 },
    hr: { interval: [22, 30], step: 2.2, nearMin: 1.0, firstDelay: 16 },
    dark: { at: 20, dur: 45 },
    activities: ['video', 'game'],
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
    newRoute: null, lesson: null,
    intro: t('intro.n', { n: DARK_DUR[grade.dark] }),
    // 第 4 天起全体 +2（用户 12-07 定）；茶歇日再 +2；第 36 天不放茶歇，但照旧多 2
    stars: dayStars(grade).map(n => n + 2 + ((day > 7 && teaDays.includes(day)) || day === 36 ? 2 : 0)),
  });
}
// 过关线跟着难度降：按每秒 2 / 2.5 / 3 下的模拟拟合，降幅故意只取约 2/3，让过关率逐步下降；改难度后要重新看 npm run sim
function dayStars(grade) {
  const b = GRADE[grade.boss], j = GRADE[grade.juan], h = GRADE[grade.hr], d = (DARK_DUR[grade.dark] - DARK_DUR[0]) / 55;
  return [
    19 - 0.5 * b - 2.0 * j - 0.2 * h - 0.2 * d,
    26 - 0.4 * b - 2.5 * j - 0.7 * h - 0.1 * d,
    31 - 0.6 * b - 3.0 * j - 0.7 * h - 0.2 * d,
  ].map(Math.round);
}
for (let r = 1; r <= ROUNDS; r++) CYCLE.forEach(mods => LEVELS.push(makeDay(r, mods, LEVELS.length + 1)));

LEVELS.forEach(lv => { lv.target = lv.stars[0]; });

export const DAYS_PER_PAGE = 6;
