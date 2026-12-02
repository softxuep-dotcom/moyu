// 熬到六点 —— 数值配置（对应设计文档第 3–5 节）
// 改数值只改这里，不要写死在逻辑里。

export const CONFIG = {
  W: 750,                 // 设计分辨率
  H: 1334,
  DAY_SECONDS: 120,       // 现实 120 秒 = 游戏内 14:00–18:00
  START_MINUTES: 14 * 60,
  GAME_MINUTES: 240,
  TO_PHONE_TIME: 0.5,     // 工作 → 休息：掏手机
  INSPECT_TIME: 3,        // 老板在桌前检查多久
  URGENT_INSPECT_TIME: 5, // 被卷王叫来的那一趟，检查得更久
  URGENT_NEAR_MIN: 0.6,   // 被卷王叫来的那一趟，近处最短停留
  WATCH_INTERVAL_MULT: 0.6, // 卷王告过状后，老板当天出门间隔 ×0.6
  RETURN_STEP_MULT: 0.7,  // 返回时每步用时倍率
  STEP_JITTER: 0.4,       // 每步用时随机 ±
  CLOSE_CALL_WINDOW: 1.0, // 收好手机后不到这么多秒老板就到了，算"险些被抓"
  COIN_CLEAR: 20,
  COIN_3STAR: 10,
  NEAR_SHADOW: 0.3,       // 每有一个人在走廊近处，阴影加这么多
  DESK_SHADOW: 0.55,      // 有人站在桌前，阴影加这么多
  MAX_SHADOW: 0.75,
  COUGH_AT: 80,           // 卷王怀疑值到这里出现"咳"气泡
  SIDE_LOOK_AT: 50,       // 卷王怀疑值到这里开始斜眼
  RESUME_COUNTDOWN: 3,
  REFLECT_NEAR: 0.38,     // HR 走到身后近处时，手机屏幕上反光人影的浓度
  REFLECT_DESK: 0.55,     // HR 站在身后检查时的反光浓度
  WIFI_WARN: 60,          // 流量到这里 Wi-Fi 图标变黄
  WIFI_DANGER: 85,        // 流量到这里变红
  IT_CUTSCENE: 1.4,       // IT 打电话的过场画面（这段时间世界暂停，不吃玩家的反应时间）
};

export const ACTIVITIES = {
  video: {
    id: 'video', name: '刷短视频', input: 'swipe', hint: '上滑手机屏幕，刷下一条',
    freshTime: 3, freshRate: 1.0, staleRate: 0.3,
    retract: 0.3, suspicionMult: 1.0, traffic: 3,
    desc: '涨得快，要不停上滑',
  },
  novel: {
    id: 'novel', name: '看小说', input: 'tap', hint: '点击手机屏幕翻页',
    freshTime: 5, freshRate: 0.8, staleRate: 0.25,
    retract: 0.15, suspicionMult: 0.6, traffic: 0.5,
    desc: '慢一点，同事不易打扰',
  },
  game: {
    id: 'game', name: '打小游戏', input: 'hold', hint: '按住手机屏幕玩',
    freshTime: 0, freshRate: 1.2, staleRate: 0,   // 按住时 1.2/秒，松手不涨
    retract: 0.5, suspicionMult: 1.4, traffic: 2.5, // 最快，但最费流量、最招卷王怀疑，收手也最慢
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
    // stars：一星（过关线）/ 二星 / 三星。按模拟定的：反应 0.5–0.8 秒、会看情况的玩家约 95 分
    day: 1, name: '周一', stars: [50, 70, 88],
    boss: { interval: [22, 30], step: 2.5, nearMin: 1.5, fake: 0, firstDelay: 10 },
    cleaner: null,
    juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'boss',
    intro: '老板会从办公室出来找人开会。\n他走到你桌前时，你在忙就不会打扰你，\n拿着手机就会被拉去开会，休息结束。',
  },
  {
    // 被阿姨骗的玩家约 78 分（二星），分得清阿姨的约 95 分（三星）
    day: 2, name: '周二', stars: [55, 75, 90],
    boss: { interval: [18, 26], step: 2.2, nearMin: 1.3, fake: 0, firstDelay: 24 },
    cleaner: { interval: [15, 22], step: 2.2, mop: 4, firstDelay: 4 },
    juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'cleaner',
    intro: '保洁阿姨也会走到走廊近处，影子和老板一模一样。\n但她不会来找你开会。先看一眼再决定。',
  },
  {
    // 会分辨阿姨、管住卷王约 76–80 分；一见影子就切的玩家约 74 分（卷王很少告状，被阿姨骗掉的时间顺带压住了怀疑）
    day: 3, name: '周三', stars: [50, 65, 80],
    boss: { interval: [18, 24], step: 2.0, nearMin: 1.2, fake: 0, firstDelay: 20 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 12 },
    juan: { up: 5, down: 15, walk: 4 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side'],
    newRoute: 'juan',
    intro: '热心同事就坐在你右边。你歇得越久，他越想聊工作；\n聊天劲头满了，他会去请老板一起来开会。',
  },
  {
    // 从周四起老板会假动作：走到一半转身回去。
    // 星级按模拟定：刷视频约 62–64 分，看小说约 51–59 分。"先切回工作再看是谁"的打法零被抓
    day: 4, name: '周四', stars: [42, 55, 65],
    boss: { interval: [16, 22], step: 2.0, nearMin: 1.1, fake: 0.10, firstDelay: 18 },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 10 },
    juan: { up: 5, down: 15, walk: 4 },
    hr: { interval: [25, 35], step: 2.5, nearMin: 1.2, firstDelay: 6 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side', 'back'],
    newRoute: 'hr',
    intro: 'HR 会从你身后的后门进来，找人填表。\n她没有影子，只在手机屏幕上留下一点反光，\n要按住「看身后」才看得清。',
  },
  {
    // 刷视频约 62–64 分（流量满一次就会招来老板），看小说约 57–62 分
    day: 5, name: '周五', stars: [42, 55, 64],
    // meeting：这段游戏时间（秒）老板开会，不会出门。30–60 秒 = 15:00–16:00
    boss: { interval: [15, 20], step: 1.8, nearMin: 1.15, fake: 0.15, firstDelay: 12, meeting: [30, 60] },
    cleaner: { interval: [15, 22], step: 2.0, mop: 4, firstDelay: 8 },
    juan: { up: 5, down: 15, walk: 4 },
    hr: { interval: [25, 35], step: 2.5, nearMin: 1.2, firstDelay: 22 },
    it: { down: 2 },
    activities: ['video', 'novel'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: '手机用久了会发烫，刷短视频升温最快。\n右上角的手机变红，就快烫得滴滴响，把老板引来。\n好消息：15:00–16:00 老板开会，不会出来。',
  },
  {
    // 刷视频约 58–62 分；打小游戏打法对约 71 分，一见影子就切的玩家打小游戏会被抓三成
    day: 6, name: '周六', stars: [40, 55, 68],
    boss: { interval: [14, 18], step: 1.7, nearMin: 1.2, fake: 0.20, firstDelay: 10 },
    cleaner: { interval: [15, 22], step: 1.8, mop: 4, firstDelay: 6 },
    juan: { up: 5, down: 15, walk: 4 },
    hr: { interval: [22, 30], step: 2.3, nearMin: 1.1, firstDelay: 16 },
    it: { down: 2 },
    activities: ['video', 'novel', 'game'],
    peeks: ['front', 'side', 'back'],
    newRoute: null,
    intro: '周六值班，大家都在。\n新的休息方式「打小游戏」：按住就涨，涨得最快，\n但收手最慢，手机也容易发烫。',
  },
];

LEVELS.forEach(lv => { lv.target = lv.stars[0]; });

// 菜单里显示但还没做的天
export const FUTURE_DAYS = [];
