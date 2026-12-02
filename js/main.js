// 带薪摸鱼 原型 —— 入口：屏幕切换、输入、存档、主循环
(function () {
  const C = MY.CONFIG, R = MY.Render, G = MY.Game;
  const canvas = document.getElementById('c');
  const ctx = canvas.getContext('2d');

  // ---------- 存档（只存本机） ----------
  const SAVE_KEY = 'daixinmoyu_proto_v1';
  function defaultSave() {
    return { unlocked: 1, stars: {}, cleared: {}, tutSeen: {}, coins: 0, salary: 0, vibrate: true };
  }
  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) return Object.assign(defaultSave(), JSON.parse(raw));
    } catch (e) { /* 隐私模式等情况读不到，直接用默认 */ }
    return defaultSave();
  }
  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* 写不进去就算了 */ }
  }
  let save = loadSave();

  const app = {
    screen: 'cover',       // cover | menu | intro | play | result
    levelIndex: 0, activity: null, game: null, seed: null,
    overlay: null,         // null | pause | hidden | countdown | bosskey
    countdown: 0,
    buttons: [], pressedId: null,
    ui: { dragOverToggle: false },
    result: null, flash: null, time: 0, debug: false,
  };

  // ---------- 画布适配 ----------
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vw = window.innerWidth, vh = window.innerHeight;
    const scale = Math.min(vw / C.W, vh / C.H);
    const cw = Math.round(C.W * scale), ch = Math.round(C.H * scale);
    canvas.style.width = cw + 'px'; canvas.style.height = ch + 'px';
    canvas.style.left = Math.round((vw - cw) / 2) + 'px';
    canvas.style.top = Math.round((vh - ch) / 2) + 'px';
    canvas.width = Math.max(1, Math.round(cw * dpr));
    canvas.height = Math.max(1, Math.round(ch * dpr));
  }
  window.addEventListener('resize', resize);
  resize();

  function toLogical(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * C.W, y: (e.clientY - r.top) / r.height * C.H };
  }
  function inRect(p, r) { return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h; }
  function hitButton(p) {
    for (let i = app.buttons.length - 1; i >= 0; i--) if (inRect(p, app.buttons[i].rect)) return app.buttons[i].id;
    return null;
  }

  // ---------- 流程 ----------
  function goMenu() { app.screen = 'menu'; app.game = null; app.overlay = null; }
  function goIntro(i) {
    app.levelIndex = i;
    const lv = MY.LEVELS[i];
    if (lv.activities.indexOf(app.activity) < 0) app.activity = lv.activities[0];
    app.screen = 'intro'; app.overlay = null;
  }
  function startPlay() {
    const lv = MY.LEVELS[app.levelIndex];
    app.game = G.create(app.levelIndex, { activity: app.activity, tutorial: !save.tutSeen[lv.day], seed: app.seed });
    app.screen = 'play'; app.overlay = null; app.ui.dragOverToggle = false;
  }
  function goResult() {
    const g = app.game, lv = g.lv;
    const stars = G.stars(g), win = g.result === 'win';
    let coins = 0;
    if (win) {
      coins = C.COIN_CLEAR + Math.floor(g.moyu - lv.target) + (stars === 3 ? C.COIN_3STAR : 0);
      save.coins += coins;
      save.cleared[lv.day] = true;
      save.stars[lv.day] = Math.max(save.stars[lv.day] || 0, stars);
      save.unlocked = Math.max(save.unlocked, Math.min(MY.LEVELS.length, app.levelIndex + 2));
    }
    writeSave();
    app.result = {
      result: g.result, stars, moyu: g.moyu, target: lv.target, levelName: lv.name,
      minutes: Math.round(g.moyuSeconds * C.GAME_MINUTES / C.DAY_SECONDS),
      closeCalls: g.stats.closeCalls, falseAlarms: g.stats.falseAlarms, revived: g.reviveUsed,
      coins, hasNext: win && app.levelIndex + 1 < MY.LEVELS.length, income: 0,
    };
    updateIncome();
    app.screen = 'result';
  }
  function updateIncome() {
    if (!app.result) return;
    app.result.income = app.result.minutes * (save.salary / 21.75 / 8 / 60);
  }
  function pauseGame() {
    if (app.game) G.endPeek(app.game);
    app.ui.dragOverToggle = false;
    app.overlay = 'pause';
  }
  function startCountdown(n) { app.overlay = 'countdown'; app.countdown = n || C.RESUME_COUNTDOWN; }
  function flash(text) { app.flash = { text, t: 2 }; }

  function bossKey() {
    if (app.overlay === 'bosskey') {
      if (app.screen === 'play' && app.game && app.game.state === 'play') startCountdown();
      else app.overlay = null;
    } else {
      if (app.game) G.endPeek(app.game);
      app.ui.dragOverToggle = false;
      app.overlay = 'bosskey';
    }
  }

  // ---------- 分享 / 月薪 ----------
  function shareText() {
    const r = app.result;
    let s = r.levelName + ' · 带薪摸鱼 ' + r.minutes + ' 分钟';
    if (save.salary > 0) s += ' = 白赚 ¥' + r.income.toFixed(1);
    return s + ' · 险些被抓 ' + r.closeCalls + ' 次';
  }
  function copyShare() {
    const s = shareText();
    try {
      navigator.clipboard.writeText(s).then(() => flash('已复制战绩'), () => flash(s));
    } catch (e) { flash(s); }
  }
  const salaryEl = document.getElementById('salary');
  const salaryInput = document.getElementById('salaryInput');
  document.getElementById('salaryOk').addEventListener('click', () => {
    const v = parseFloat(salaryInput.value);
    if (v > 0) { save.salary = v; writeSave(); updateIncome(); }
    salaryEl.classList.remove('show');
  });
  document.getElementById('salaryCancel').addEventListener('click', () => salaryEl.classList.remove('show'));
  function askSalary() {
    salaryInput.value = save.salary || '';
    salaryEl.classList.add('show');
    setTimeout(() => salaryInput.focus(), 50);
  }

  function onButton(id) {
    if (id.indexOf('day:') === 0) { goIntro(+id.slice(4)); return; }
    if (id.indexOf('act:') === 0) { app.activity = id.slice(4); return; }
    switch (id) {
      case 'cover': goMenu(); break;
      case 'start': startPlay(); break;
      case 'menu': case 'quit': goMenu(); break;
      case 'pause': if (app.screen === 'play' && !app.overlay && app.game.state === 'play') pauseGame(); break;
      case 'resume': startCountdown(); break;
      case 'revive': if (G.revive(app.game)) startCountdown(2); break;
      case 'retry': startPlay(); break;
      case 'next': goIntro(app.levelIndex + 1); break;
      case 'salary': askSalary(); break;
      case 'copy': copyShare(); break;
      case 'vibrate': save.vibrate = !save.vibrate; writeSave(); break;
      case 'reset':
        if (window.confirm('清空所有存档？')) { save = defaultSave(); writeSave(); }
        break;
    }
  }

  // ---------- 触摸 / 鼠标 ----------
  const pointers = new Map();
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 某些浏览器不支持 */ }
    const p = toLogical(e);
    const ptr = { x: p.x, y: p.y, sx: p.x, sy: p.y, st: performance.now(), role: null, btn: null };
    pointers.set(e.pointerId, ptr);
    if (pointers.size >= 2) { twoFinger(); return; }
    onDown(ptr);
  });
  canvas.addEventListener('pointermove', e => {
    const ptr = pointers.get(e.pointerId);
    if (!ptr) return;
    const p = toLogical(e);
    ptr.x = p.x; ptr.y = p.y;
    if (ptr.role && ptr.role.indexOf('peek:') === 0 && app.game) {
      app.ui.dragOverToggle = inRect(p, R.playLayout(app.game.lv).toggle);
    }
  });
  canvas.addEventListener('pointerup', e => {
    const ptr = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (ptr) onUp(ptr, false);
  });
  canvas.addEventListener('pointercancel', e => {
    const ptr = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (ptr) onUp(ptr, true);
  });

  function twoFinger() {
    for (const ptr of pointers.values()) ptr.role = 'none';
    app.pressedId = null;
    bossKey();
  }

  function onDown(ptr) {
    if (app.overlay === 'bosskey' || app.overlay === 'countdown') return;
    const g = app.game;
    if (app.screen === 'play' && !app.overlay && g && g.state === 'play') {
      const L = R.playLayout(g.lv);
      if (inRect(ptr, L.pause)) { ptr.role = 'pause'; return; }
      for (const dir of Object.keys(L.peeks)) {
        if (inRect(ptr, L.peeks[dir])) { G.startPeek(g, dir); ptr.role = 'peek:' + dir; return; }
      }
      if (inRect(ptr, L.toggle)) { G.toggleHands(g); ptr.role = 'toggle'; return; }
      if (inRect(ptr, L.view)) {
        ptr.role = 'phone';
        if (g.act.input === 'hold') G.phoneInput(g, 'holdStart'); // 打小游戏：按住就开始
        return;
      }
      return;
    }
    const id = hitButton(ptr);
    if (id) { ptr.role = 'button'; ptr.btn = id; app.pressedId = id; }
  }

  function onUp(ptr, cancelled) {
    const g = app.game;
    app.pressedId = null;
    if (!ptr.role || ptr.role === 'none') return;
    if (ptr.role === 'phone' && g && g.act.input === 'hold') { G.phoneInput(g, 'holdEnd'); return; }
    if (ptr.role.indexOf('peek:') === 0) {
      if (g) {
        G.endPeek(g, ptr.role.slice(5));
        // 按住"看"的同时滑到大按钮上松手 = 切换
        if (!cancelled && inRect(ptr, R.playLayout(g.lv).toggle)) G.toggleHands(g);
      }
      app.ui.dragOverToggle = false;
      return;
    }
    if (cancelled) return;
    if (ptr.role === 'pause') {
      if (g && inRect(ptr, R.playLayout(g.lv).pause)) onButton('pause');
      return;
    }
    if (ptr.role === 'phone') {
      const dx = ptr.x - ptr.sx, dy = ptr.y - ptr.sy, dt = performance.now() - ptr.st;
      if (dy < -60 && Math.abs(dy) > Math.abs(dx)) G.phoneInput(g, 'swipe');
      else if (Math.abs(dx) < 25 && Math.abs(dy) < 25 && dt < 500) G.phoneInput(g, 'tap');
      return;
    }
    if (ptr.role === 'button') {
      const id = hitButton(ptr);
      if (id === ptr.btn) onButton(id);
    }
  }

  // ---------- 键盘（电脑上调试用） ----------
  const KEY_PEEK = { ArrowUp: 'front', KeyW: 'front', ArrowRight: 'side', KeyD: 'side', ArrowLeft: 'back', KeyA: 'back' };
  const KEY_PHONE = { KeyS: 1, Enter: 1, ArrowDown: 1 };
  window.addEventListener('keydown', e => {
    if (salaryEl.classList.contains('show')) return;
    if (e.code === 'KeyB') { if (!e.repeat) bossKey(); e.preventDefault(); return; }
    const g = app.game;
    if (KEY_PEEK[e.code] || e.code === 'Space') e.preventDefault();
    if (e.repeat || app.screen !== 'play' || app.overlay || !g) return;
    if (e.code === 'Escape' || e.code === 'KeyP') { onButton('pause'); return; }
    if (g.state !== 'play') return;
    if (KEY_PEEK[e.code]) G.startPeek(g, KEY_PEEK[e.code]);
    else if (e.code === 'Space') G.toggleHands(g);
    else if (KEY_PHONE[e.code]) G.phoneInput(g, g.act.input === 'hold' ? 'holdStart' : 'swipe');
  });
  window.addEventListener('keyup', e => {
    const g = app.game;
    if (g && KEY_PEEK[e.code]) G.endPeek(g, KEY_PEEK[e.code]);
    if (g && KEY_PHONE[e.code] && g.act.input === 'hold') G.phoneInput(g, 'holdEnd');
  });

  // ---------- 切到后台自动暂停 ----------
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (app.screen === 'play' && app.game && app.game.state === 'play' && !app.overlay) {
        G.endPeek(app.game);
        G.phoneInput(app.game, 'holdEnd');
        app.ui.dragOverToggle = false;
        app.overlay = 'hidden';
      }
    } else if (app.overlay === 'hidden') {
      startCountdown();
    }
  });

  // ---------- 主循环 ----------
  function vibrate(pattern) {
    if (!save.vibrate) return;
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* 不支持就算了 */ }
  }
  function processEvents(g) {
    for (const ev of g.events) {
      if (ev.type === 'near') vibrate(35);
      if (ev.type === 'caught') vibrate([60, 40, 120]);
    }
    g.events.length = 0;
  }

  function tick(dt) {
    app.time += dt;
    if (app.flash) { app.flash.t -= dt; if (app.flash.t <= 0) app.flash = null; }
    if (app.screen !== 'play' || !app.game) return;
    const g = app.game;
    if (app.overlay === 'countdown') {
      app.countdown -= dt;
      if (app.countdown <= 0) app.overlay = null;
      return;
    }
    if (app.overlay) return;
    G.update(g, dt);
    processEvents(g);
    if (g.tutEnabled && !g.tut && !save.tutSeen[g.lv.day]) { save.tutSeen[g.lv.day] = true; writeSave(); }
    if (g.state === 'done') goResult();
  }

  function drawFlash() {
    const f = app.flash;
    ctx.save();
    ctx.globalAlpha = Math.min(1, f.t * 3);
    ctx.font = '600 28px "PingFang SC","Microsoft YaHei",sans-serif';
    const w = Math.min(700, ctx.measureText(f.text).width + 48);
    ctx.fillStyle = 'rgba(40,40,46,0.92)';
    ctx.fillRect(375 - w / 2, 60, w, 60);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(f.text, 375, 90, 680);
    ctx.restore();
  }

  function draw() {
    const k = canvas.width / C.W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    app.buttons = [];
    if (app.overlay === 'bosskey') { R.drawBossKey(ctx); return; }
    switch (app.screen) {
      case 'cover': R.drawCover(ctx, app, app.time); break;
      case 'menu': R.drawMenu(ctx, app, save); break;
      case 'intro': R.drawIntro(ctx, app, MY.LEVELS[app.levelIndex], app.activity); break;
      case 'play':
        R.drawPlay(ctx, app, app.game, app.time);
        if (app.game.state === 'caught') R.drawCaught(ctx, app, app.game);
        if (app.overlay === 'pause' || app.overlay === 'hidden') R.drawPause(ctx, app);
        if (app.overlay === 'countdown') R.drawCountdown(ctx, Math.ceil(app.countdown));
        break;
      case 'result': R.drawResult(ctx, app, app.result, save); break;
    }
    if (app.flash) drawFlash();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    tick(dt);
    draw();
    requestAnimationFrame(frame);
  }

  // ---------- 调试入口 ----------
  // #day=2 直接进周二开场；#play=3 直接开玩周三；#debug 显示内部状态；#seed=123 固定随机
  const params = new URLSearchParams(location.hash.slice(1));
  if (params.has('debug')) app.debug = true;
  if (params.has('seed')) app.seed = +params.get('seed');
  const jump = params.get('play') || params.get('day');
  if (jump) {
    const i = Math.max(1, Math.min(MY.LEVELS.length, +jump || 1)) - 1;
    save.unlocked = Math.max(save.unlocked, i + 1);
    goIntro(i);
    if (params.has('play')) startPlay();
  }

  window.__MY = {
    app, G, R,
    get save() { return save; },
    tick, draw, onButton,
    // 手动推进（预览面板隐藏时 requestAnimationFrame 不跑，用这个测）
    step(dt, n) {
      for (let i = 0; i < (n || 1); i++) tick(dt);
      draw();
      const g = app.game;
      return g ? { screen: app.screen, t: +g.t.toFixed(2), moyu: +g.moyu.toFixed(1), state: g.state, hands: g.hands } : { screen: app.screen };
    },
    startDay(i, activity, opts) {
      opts = opts || {};
      if (opts.noTutorial) save.tutSeen[MY.LEVELS[i].day] = true;
      goIntro(i);
      if (activity) app.activity = activity;
      startPlay();
      return app.game;
    },
  };

  draw();
  requestAnimationFrame(frame);
})();
