// 带薪摸鱼 原型 —— 数值配置（对应设计文档第 3–5 节）
// 改数值只改这里，不要写死在逻辑里。
window.MY = window.MY || {};

MY.CONFIG = {
  W: 750,                 // 设计分辨率
  H: 1334,
  DAY_SECONDS: 120,       // 现实 120 秒 = 游戏内 14:00–18:00
  START_MINUTES: 14 * 60,
  GAME_MINUTES: 240,
  TO_PHONE_TIME: 0.5,     // 工作 → 摸鱼：掏手机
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
};

MY.ACTIVITIES = {
  video: {
    id: 'video', name: '刷短视频', input: 'swipe', hint: '上滑手机屏幕，刷下一条',
    freshTime: 3, freshRate: 1.0, staleRate: 0.3,
    retract: 0.3, suspicionMult: 1.0,
    desc: '涨得快，要不停上滑',
  },
  novel: {
    id: 'novel', name: '看小说', input: 'tap', hint: '点击手机屏幕翻页',
    freshTime: 5, freshRate: 0.8, staleRate: 0.25,
    retract: 0.15, suspicionMult: 0.6,
    desc: '慢一点，卷王不易起疑',
  },
};

// 短视频内容（P1 的占位）
MY.VIDEOS = [
  { title: '橘猫把杯子\n推下桌', color: '#F2B880' },
  { title: '一碗冒热气\n的面', color: '#F5D27A' },
  { title: '戴墨镜的\n柴犬', color: '#A8D5BA' },
  { title: '海边日落', color: '#F4A6A0' },
  { title: '跳舞的小人', color: '#B9A7E8' },
  { title: '切彩色肥皂', color: '#9FD3E6' },
];

MY.LEVELS = [
  {
    // stars：一星（过关线）/ 二星 / 三星。按模拟定的：反应 0.5–0.8 秒、会看情况的玩家约 95 分
    day: 1, name: '周一', stars: [50, 70, 88],
    boss: { interval: [22, 30], step: 2.5, nearMin: 1.5, fake: 0, firstDelay: 10 },
    cleaner: null,
    juan: null,
    activities: ['video'],
    peeks: ['front'],
    newRoute: 'boss',
    intro: '老板会从办公室出来巡视。\n他走到你桌前的那一刻，你必须在工作。',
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
    intro: '保洁阿姨也会走到走廊近处，影子和老板一模一样。\n但她不会走到你桌前。先看一眼再决定。',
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
    intro: '卷王就坐在你右边。你摸鱼越久，他越怀疑；\n怀疑满了，他会去找老板告状。',
  },
];

MY.LEVELS.forEach(lv => { lv.target = lv.stars[0]; });

// 菜单里显示但还没做的天
MY.FUTURE_DAYS = ['周四', '周五', '周六'];
