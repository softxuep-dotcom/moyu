// 带薪摸鱼 原型 —— 占位图绘制
// 每块占位图左上角标着设计文档里的美术编号（B1、B2、E1…），之后用正式图替换。
(function () {
  const C = MY.CONFIG;
  const W = C.W, H = C.H;
  const FONT = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const VIEW = { x: 0, y: 150, w: 750, h: 860 };
  const reference = new Image();
  reference.src = '桌下偷看手机的摸鱼时刻.png';
  const PHONE = { x: 252, y: 426, w: 246, h: 442 };

  function drawIllustratedPhone(ctx, g, off, withBg) {
    ctx.save();
    ctx.translate(VIEW.x, VIEW.y + off);
    ctx.scale(VIEW.w / 1024, VIEW.h / 1024);
    ctx.translate(0, -133);
    if (!withBg) {
      // Keep the hands, sleeves and handset together while the work view is revealed.
      polyClip(ctx, [[0,1105],[93,910],[153,872],[226,740],[289,650],[347,625],
        [350,482],[375,461],[665,451],[691,474],[693,624],[734,593],
        [779,630],[820,733],[889,867],[935,884],[1024,1010],[1024,1157],[0,1157]]);
    }
    ctx.drawImage(reference,0,133,1024,1024,0,133,1024,1024);
    if (withBg) {
      // Rebuild the clear desktop so the warning shadow comes only from gameplay.
      ctx.drawImage(reference,312,137,32,309,328,137,445,309);
    }
    if (g.act.id !== 'video' || g.contentIndex % MY.VIDEOS.length !== 0) {
      ctx.save();
      rr(ctx,377,498,280,483,28); ctx.clip();
      const video = MY.VIDEOS[g.contentIndex % MY.VIDEOS.length];
      ctx.fillStyle = g.act.id === 'video' ? video.color : '#FBF7EE';
      ctx.fillRect(377,498,280,483);
      if (g.act.id === 'video') lines(ctx,video.title,517,730,32,COL.ink,'center',true);
      else {
        text(ctx,'第 ' + g.page + ' 页',517,550,24,COL.sub,'center',true);

        ctx.fillStyle='#D8D0BE';
        for(let i=0;i<10;i++) ctx.fillRect(400,590+i*32,150+65*Math.abs(Math.sin(g.page+i)),8);
      }
      ctx.restore();
    }
    const fresh = Math.max(0,1-(g.t-g.lastInput)/g.act.freshTime);
    box(ctx,390,907,250,56,12,'rgba(40,35,32,0.75)');
    text(ctx,fresh ? '+'+g.act.freshRate.toFixed(1)+' / 秒' : (g.act.id==='video'?'上滑下一条':'点击翻页'),515,930,22,'#fff','center',true);
    if(fresh) box(ctx,400,950,230*fresh,5,2,COL.teal);
    ctx.restore();
  }

  function polyClip(ctx, points) {
    ctx.beginPath();
    ctx.moveTo(points[0][0],points[0][1]);
    for(const [x,y] of points.slice(1)) ctx.lineTo(x,y);
    ctx.closePath(); ctx.clip();
  }
  const COL = {
    bg: '#F4F1EA', ink: '#3A3A3A', sub: '#7A7A7A', faint: '#B8B2A4', line: '#D9D4C7',
    teal: '#1D9E75', coral: '#D85A30', amber: '#EF9F27', blue: '#3A6EA5', purple: '#8E7CC3',
    panel: '#FFFFFF', skin: '#F6D3B3', hair: '#4A3F35', outline: '#3A3A3A',
  };

  // ---------- 美术图（assets/manifest.js 由 tools/build_assets.py 生成；没有图的地方用占位图） ----------
  const ART = (function () {
    const M = MY.ART_MANIFEST || null;
    const cache = {};
    function img(src) {
      if (!src) return null;
      let im = cache[src];
      if (!im) {
        im = new Image();
        im.onload = () => { im._ok = true; };
        im.src = src;
        cache[src] = im;
      }
      return im._ok ? im : null;
    }
    if (M) {
      ['b1', 'b1_hand', 'b2', 'b2_open', 'b3', 'b4', 'b4_open', 'b4_face', 'e1', 'e2', 'e3', 'e4', 'e5', 'e7', 's3']
        .forEach(k => M[k] && img(M[k].src));
      (M.videos || []).forEach(img);
      (M.games || []).forEach(img);
      Object.keys(M.sprites || {}).forEach(n => M.sprites[n].forEach(s => img(s.src)));
      if (M.b3) Object.keys(M.b3.patches).forEach(k => img(M.b3.patches[k].src));
    }
    return {
      M,
      get(key) { return M && M[key] ? img(M[key].src) : null; },
      patch(key, name) { const p = M && M[key] && M[key].patches && M[key].patches[name]; return p ? img(p.src) : null; },
      video(i) { return M && M.videos && M.videos.length ? img(M.videos[i % M.videos.length]) : null; },
      game(i) { return M && M.games && M.games.length ? img(M.games[i % M.games.length]) : null; },
      sprite(name, i) {
        const meta = M && M.sprites && M.sprites[name] && M.sprites[name][i];
        const im = meta ? img(meta.src) : null;
        return im ? { im, meta } : null;
      },
    };
  })();

  // 按脚底位置画角色：(cx, feet) 是脚底中点，h 是这个角色站直时的高度
  function drawSprite(ctx, sp, cx, feet, h) {
    const dh = h * sp.meta.rel, dw = dh * sp.meta.w / sp.meta.h;
    ctx.drawImage(sp.im, cx - dw / 2, feet - dh, dw, dh);
  }
  // 按"盖满"方式把图画进矩形（多出来的部分居中裁掉）
  function drawImgCover(ctx, im, r) {
    const s = Math.max(r.w / im.width, r.h / im.height);
    const sw = r.w / s, sh = r.h / s;
    ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, r.x, r.y, r.w, r.h);
  }

  // ---------- 基础 ----------
  function font(px, bold) { return (bold ? '600 ' : '400 ') + px + 'px ' + FONT; }
  function rr(ctx, x, y, w, h, r, keepPath) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    if (!keepPath) ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function box(ctx, x, y, w, h, r, fill, stroke, lw) {
    rr(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function circle(ctx, x, y, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function poly(ctx, pts, fill) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
  }
  function text(ctx, s, x, y, px, color, align, bold) {
    ctx.font = font(px, bold); ctx.fillStyle = color;
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(s, x, y);
  }
  // 多行文字，(x, cy) 是整段的垂直中心
  function lines(ctx, s, x, cy, px, color, align, bold, lh) {
    const arr = String(s).split('\n');
    lh = lh || px * 1.45;
    const top = cy - (arr.length - 1) * lh / 2;
    arr.forEach((l, i) => text(ctx, l, x, top + i * lh, px, color, align, bold));
  }
  function tag(ctx, id, x, y) {
    ctx.font = font(18, true);
    const w = ctx.measureText(id).width + 18;
    box(ctx, x, y, w, 30, 8, 'rgba(0,0,0,0.42)');
    text(ctx, id, x + 9, y + 15, 18, '#fff', 'left', true);
  }
  function button(ctx, app, id, r, label, opts) {
    opts = opts || {};
    const pressed = app && app.pressedId === id;
    box(ctx, r.x, r.y + (pressed ? 3 : 0), r.w, r.h, opts.radius || 26, opts.fill || COL.ink, opts.stroke, opts.lw);
    lines(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + (pressed ? 3 : 0), opts.size || 34, opts.color || '#fff', 'center', true);
    if (app) app.buttons.push({ id, rect: r });
  }
  function pulse(time, speed) { return 0.5 + 0.5 * Math.sin(time * (speed || 6)); }

  // ---------- 布局 ----------
  function playLayout(lv) {
    const L = {
      view: VIEW, phone: hasPhoneArt() ? artScreenRect() : PHONE,
      pause: { x: 650, y: 18, w: 82, h: 74 },
      peeks: {},
      toggle: { x: 60, y: 1172, w: 630, h: 120 },
    };
    const n = lv.peeks.length, gap = 20, total = 630;
    const w = (total - gap * (n - 1)) / n;
    lv.peeks.forEach((p, i) => { L.peeks[p] = { x: 60 + i * (w + gap), y: 1036, w, h: 112 }; });
    return L;
  }

  // ---------- 人物占位 ----------
  // kind: boss | cleaner | juan | player
  function person(ctx, x, feet, s, kind, o) {
    o = o || {};
    const back = !!o.back;
    const shirt = { boss: '#A9C8EA', cleaner: '#9DB9D3', juan: '#FFFFFF', player: '#9AA0A6' }[kind];
    const pants = { boss: '#4B5563', cleaner: '#6B7280', juan: '#374151', player: '#4B5563' }[kind];
    ctx.save();
    ctx.lineJoin = 'round';
    // 清洁车（在身后一侧）
    if (kind === 'cleaner' && o.cart !== false) {
      const cx = x + 70 * s, cy = feet - 120 * s;
      ctx.strokeStyle = '#8A7F6E'; ctx.lineWidth = 6 * s;
      ctx.beginPath(); ctx.moveTo(cx + 85 * s, cy - 10 * s); ctx.lineTo(cx + 100 * s, cy - 150 * s); ctx.stroke(); // 拖把杆
      box(ctx, cx + 82 * s, cy - 175 * s, 40 * s, 30 * s, 8 * s, '#D9D2C3', COL.outline, 2 * s);       // 拖把头
      box(ctx, cx, cy, 100 * s, 105 * s, 12 * s, '#F2C14E', COL.outline, 3 * s);
      box(ctx, cx + 15 * s, cy + 20 * s, 70 * s, 40 * s, 8 * s, '#6FA8DC');                             // 水桶
      circle(ctx, cx + 18 * s, feet - 8 * s, 10 * s, '#555');
      circle(ctx, cx + 82 * s, feet - 8 * s, 10 * s, '#555');
    }
    // 腿
    ctx.fillStyle = pants;
    ctx.fillRect(x - 40 * s, feet - 58 * s, 32 * s, 58 * s);
    ctx.fillRect(x + 8 * s, feet - 58 * s, 32 * s, 58 * s);
    // 身体
    box(ctx, x - 62 * s, feet - 218 * s, 124 * s, 172 * s, 36 * s, shirt, COL.outline, 3 * s);
    if (!back && kind === 'cleaner') box(ctx, x - 44 * s, feet - 180 * s, 88 * s, 128 * s, 14 * s, '#3E7CB1');
    if (!back && kind === 'boss') {
      ctx.fillStyle = '#2F3E5C';
      ctx.beginPath();
      ctx.moveTo(x - 11 * s, feet - 214 * s); ctx.lineTo(x + 11 * s, feet - 214 * s);
      ctx.lineTo(x + 7 * s, feet - 122 * s); ctx.lineTo(x, feet - 108 * s); ctx.lineTo(x - 7 * s, feet - 122 * s);
      ctx.closePath(); ctx.fill();
      box(ctx, x + 64 * s, feet - 160 * s, 26 * s, 52 * s, 7 * s, '#C0392B', COL.outline, 2 * s); // 保温杯
    }
    if (!back && kind === 'juan') {
      ctx.strokeStyle = COL.outline; ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(x, feet - 214 * s); ctx.lineTo(x, feet - 60 * s); ctx.stroke();       // 扣到顶的衬衫
    }
    // 头
    const hy = feet - 275 * s, hr = 64 * s;
    circle(ctx, x, hy, hr, COL.skin, COL.outline, 3 * s);
    // 头发 / 帽子
    if (kind === 'cleaner') {
      box(ctx, x - 62 * s, hy - 70 * s, 124 * s, 46 * s, 18 * s, '#EDE6D6', COL.outline, 2 * s);
    } else if (back) {
      circle(ctx, x, hy, hr - 2 * s, COL.hair);
    } else if (kind === 'boss') {
      ctx.fillStyle = COL.hair; // 发际线高，只有两侧
      ctx.beginPath(); ctx.ellipse(x - 56 * s, hy - 8 * s, 14 * s, 30 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + 56 * s, hy - 8 * s, 14 * s, 30 * s, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = COL.hair;
      ctx.beginPath(); ctx.arc(x, hy, hr, Math.PI * 1.05, Math.PI * 1.95); ctx.closePath(); ctx.fill();
    }
    if (!back) {
      const look = (o.look || 0) * 6 * s;
      // 眼睛
      circle(ctx, x - 22 * s + look, hy + 4 * s, 6 * s, COL.outline);
      circle(ctx, x + 22 * s + look, hy + 4 * s, 6 * s, COL.outline);
      if (kind === 'boss' || kind === 'juan') {
        ctx.strokeStyle = COL.outline; ctx.lineWidth = 3 * s;
        const r = kind === 'juan' ? 4 * s : 10 * s;
        rr(ctx, x - 38 * s, hy - 10 * s, 30 * s, 26 * s, r); ctx.stroke();
        rr(ctx, x + 8 * s, hy - 10 * s, 30 * s, 26 * s, r); ctx.stroke();
      }
      if (o.brow) {
        ctx.strokeStyle = COL.outline; ctx.lineWidth = 4 * s;
        ctx.beginPath(); ctx.moveTo(x - 38 * s, hy - 26 * s); ctx.lineTo(x - 10 * s, hy - 16 * s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 38 * s, hy - 26 * s); ctx.lineTo(x + 10 * s, hy - 16 * s); ctx.stroke();
      }
      // 嘴
      ctx.strokeStyle = COL.outline; ctx.lineWidth = 3 * s;
      ctx.beginPath();
      if (o.mouth === 'smirk') { ctx.moveTo(x - 16 * s, hy + 34 * s); ctx.quadraticCurveTo(x + 4 * s, hy + 40 * s, x + 22 * s, hy + 26 * s); }
      else if (o.mouth === 'smile') { ctx.arc(x, hy + 24 * s, 16 * s, 0.15 * Math.PI, 0.85 * Math.PI); }
      else { ctx.moveTo(x - 14 * s, hy + 32 * s); ctx.lineTo(x + 14 * s, hy + 32 * s); }
      ctx.stroke();
    }
    if (o.phone) box(ctx, x - 104 * s, hy + 6 * s, 38 * s, 66 * s, 8 * s, '#1F2328', COL.outline, 2 * s);
    if (o.label) {
      ctx.font = font(Math.max(18, 26 * s), true);
      const tw = ctx.measureText(o.label).width + 20;
      box(ctx, x - tw / 2, hy - hr - 52 * s, tw, Math.max(28, 38 * s), 10, 'rgba(255,255,255,0.9)', COL.outline, 1.5);
      text(ctx, o.label, x, hy - hr - 52 * s + Math.max(14, 19 * s), Math.max(18, 26 * s), COL.ink, 'center', true);
    }
    ctx.restore();
  }

  // ---------- 主画面：手机（B1 + P1） ----------
  function drawDeskBg(ctx) {
    ctx.fillStyle = '#5B6472'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    ctx.fillStyle = '#C8A97E'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, 150);          // 桌沿
    ctx.fillStyle = '#B08F63'; ctx.fillRect(VIEW.x, VIEW.y + 140, VIEW.w, 12);
    box(ctx, 40, 168, 220, 70, 8, '#E5E7EB', '#9CA3AF', 2);                          // 键盘一角
    box(ctx, 600, 170, 70, 80, 10, '#F4F1EA', '#9CA3AF', 2);                         // 马克杯
  }

  // 正式图（B1 桌面 + B1-手）里手机屏幕在主画面上的位置
  function artScreenRect() {
    const M = ART.M, s = VIEW.w / M.b1_hand.w, sc = M.b1_hand.screen;
    return { x: VIEW.x + sc.x * s, y: VIEW.y + sc.y * s, w: sc.w * s, h: sc.h * s };
  }
  function hasPhoneArt() { return !!(ART.get('b1') && ART.get('b1_hand')); }

  // 手机屏幕里的内容（短视频 P1 / 小说页）和"精彩度"提示
  function drawScreenContent(ctx, g, r) {
    if (g.act.input === 'hold') { drawGameScreen(ctx, g, r); drawReflection(ctx, g, r); return; }
    const fresh = Math.max(0, g.act.freshTime - (g.t - g.lastInput)) / g.act.freshTime;
    if (g.act.id === 'video') {
      const im = ART.video(g.contentIndex);
      if (im) drawImgCover(ctx, im, r);
      else {
        const v = MY.VIDEOS[g.contentIndex % MY.VIDEOS.length];
        ctx.fillStyle = v.color; ctx.fillRect(r.x, r.y, r.w, r.h);
        lines(ctx, v.title, r.x + r.w / 2, r.y + r.h * 0.45, 30, COL.ink, 'center', true);
      }
    } else {
      ctx.fillStyle = '#FBF7EE'; ctx.fillRect(r.x, r.y, r.w, r.h);
      text(ctx, '第 ' + g.page + ' 页', r.x + r.w / 2, r.y + 40, 22, COL.sub, 'center', true);
      const n = Math.floor((r.h - 150) / 30);
      for (let i = 0; i < n; i++) {
        const lw = (r.w - 50) * (0.55 + 0.45 * Math.abs(Math.sin((g.page * 13 + i) * 1.7)));
        ctx.fillStyle = '#D8D0BE'; ctx.fillRect(r.x + 25, r.y + 75 + i * 30, lw, 10);
      }
    }
    const pw = Math.min(250, r.w - 30), px = r.x + (r.w - pw) / 2, py = r.y + r.h - 72;
    box(ctx, px, py, pw, 54, 14, 'rgba(40,35,32,0.75)');
    text(ctx, fresh > 0 ? '+' + g.act.freshRate.toFixed(1) + ' / 秒' : (g.act.id === 'video' ? '看完了 · 上滑' : '看完了 · 点击翻页'),
      r.x + r.w / 2, py + 22, 22, fresh > 0 ? '#FFFFFF' : '#FCD9A8', 'center', true);
    if (fresh > 0) box(ctx, px + 12, py + 41, (pw - 24) * fresh, 6, 3, COL.teal);
    drawReflection(ctx, g, r);
  }

  // 打小游戏（P2）：按住时画面在三个小游戏之间轮换，松手就暗下来
  function drawGameScreen(ctx, g, r) {
    const idx = g.holding ? Math.floor(g.t / 2) : g.contentIndex;
    const im = ART.game(idx);
    if (im) drawImgCover(ctx, im, r);
    else {
      ctx.fillStyle = ['#1B1F3B', '#2A1B3D', '#3B82C4'][idx % 3]; ctx.fillRect(r.x, r.y, r.w, r.h);
      lines(ctx, ['打砖块', '宝石消除', '跑酷'][idx % 3], r.x + r.w / 2, r.y + r.h * 0.45, 30, '#FFFFFF', 'center', true);
    }
    if (!g.holding) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(r.x, r.y, r.w, r.h); }
    const pw = Math.min(250, r.w - 30), px = r.x + (r.w - pw) / 2, py = r.y + r.h - 72;
    box(ctx, px, py, pw, 54, 14, 'rgba(40,35,32,0.75)');
    text(ctx, g.holding ? '+' + g.act.freshRate.toFixed(1) + ' / 秒' : '按住屏幕玩', r.x + r.w / 2, py + 27, 22,
      g.holding ? '#FFFFFF' : '#FCD9A8', 'center', true);
  }

  // HR 走到身后时，手机屏幕上映出一个模糊的人影（屏幕反光）
  function drawReflection(ctx, g, r) {
    const lvl = MY.Game.reflectLevel(g);
    if (lvl <= 0) return;
    ctx.save();
    ctx.fillStyle = 'rgba(20,22,30,' + lvl + ')';
    const cx = r.x + r.w * 0.62, cy = r.y + r.h * 0.3;
    ctx.beginPath(); ctx.ellipse(cx, cy, r.w * 0.17, r.w * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx, cy + r.w * 0.55, r.w * 0.4, r.w * 0.33, 0, Math.PI, 0); ctx.fill();
    // 一道斜的高光，看起来像玻璃反光
    ctx.fillStyle = 'rgba(255,255,255,' + (lvl * 0.5) + ')';
    poly(ctx, [[r.x + r.w * 0.15, r.y], [r.x + r.w * 0.35, r.y], [r.x + r.w * 0.05, r.y + r.h * 0.6], [r.x - r.w * 0.15, r.y + r.h * 0.6]], ctx.fillStyle);
    ctx.restore();
  }

  function drawArtPhone(ctx, g, off, withBg) {
    if (withBg) ctx.drawImage(ART.get('b1'), VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    const r = artScreenRect();
    r.y += off;
    ctx.save();
    rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 22); ctx.clip();
    drawScreenContent(ctx, g, r);
    ctx.restore();
    ctx.drawImage(ART.get('b1_hand'), VIEW.x, VIEW.y + off, VIEW.w, VIEW.h); // 手和手机壳盖在屏幕内容上
  }

  function drawPhone(ctx, g, off, withBg, time) {
    if (hasPhoneArt()) return drawArtPhone(ctx, g, off, withBg);
    if (reference.complete && reference.naturalWidth) return drawIllustratedPhone(ctx,g,off,withBg);
    if (withBg) { drawDeskBg(ctx); tag(ctx, 'B1 摸鱼视角', 16, VIEW.y + 16); }
    const p = { x: PHONE.x, y: PHONE.y + off, w: PHONE.w, h: PHONE.h };
    // 手
    ctx.fillStyle = COL.skin;
    ctx.beginPath(); ctx.ellipse(p.x + 8, p.y + p.h * 0.7, 58, 140, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(p.x + p.w - 8, p.y + p.h * 0.7, 58, 140, 0.15, 0, Math.PI * 2); ctx.fill();
    box(ctx, p.x, p.y, p.w, p.h, 50, '#1F2328', '#111', 3);
    const s = { x: p.x + 18, y: p.y + 44, w: p.w - 36, h: p.h - 76 };
    ctx.save();
    rr(ctx, s.x, s.y, s.w, s.h, 26); ctx.clip();
    const fresh = Math.max(0, g.act.freshTime - (g.t - g.lastInput)) / g.act.freshTime;
    if (g.act.id === 'video') {
      const v = MY.VIDEOS[g.contentIndex % MY.VIDEOS.length];
      ctx.fillStyle = v.color; ctx.fillRect(s.x, s.y, s.w, s.h);
      poly(ctx, [[s.x + s.w / 2 - 30, s.y + 250], [s.x + s.w / 2 - 30, s.y + 330], [s.x + s.w / 2 + 40, s.y + 290]], 'rgba(255,255,255,0.75)');
      lines(ctx, v.title, s.x + s.w / 2, s.y + 430, 40, '#3A3A3A', 'center', true);
    } else {
      ctx.fillStyle = '#FBF7EE'; ctx.fillRect(s.x, s.y, s.w, s.h);
      text(ctx, '第 ' + g.page + ' 页', s.x + s.w / 2, s.y + 60, 26, COL.sub, 'center', true);
      for (let i = 0; i < 14; i++) {
        const lw = (s.w - 70) * (0.55 + 0.45 * Math.abs(Math.sin((g.page * 13 + i) * 1.7)));
        ctx.fillStyle = '#D8D0BE'; ctx.fillRect(s.x + 35, s.y + 110 + i * 38, lw, 14);
      }
    }
    tag(ctx, 'P1', s.x + 10, s.y + 10);
    // 精彩度：决定涨得快还是慢
    box(ctx, s.x + 24, s.y + s.h - 96, s.w - 48, 14, 7, 'rgba(0,0,0,0.15)');
    if (fresh > 0) box(ctx, s.x + 24, s.y + s.h - 96, (s.w - 48) * fresh, 14, 7, COL.teal);
    if (fresh > 0) text(ctx, '+' + g.act.freshRate.toFixed(1) + ' / 秒', s.x + s.w / 2, s.y + s.h - 50, 28, COL.teal, 'center', true);
    else text(ctx, g.act.id === 'video' ? '看完了 · 上滑下一条' : '这页看完了 · 点击翻页', s.x + s.w / 2, s.y + s.h - 50, 26, '#B45309', 'center', true);
    ctx.restore();
  }

  // ---------- 主画面：工作（通用表格，也用作老板键） ----------
  const SHEET = (function () {
    let a = 20261201; const rnd = () => (a = (a * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    const rows = [];
    for (let r = 0; r < 30; r++) { const row = []; for (let c = 0; c < 6; c++) row.push(Math.round(rnd() * 99999) / 10); rows.push(row); }
    return rows;
  })();

  function drawWork(ctx, rect, showTag) {
    const { x, y, w, h } = rect;
    ctx.fillStyle = '#4A4E57'; ctx.fillRect(x, y, w, h);
    const ix = x + 20, iy = y + 20, iw = w - 40, ih = h - 40;
    ctx.save();
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(ix, iy, iw, ih);
    rr(ctx, ix, iy, iw, ih, 0); ctx.clip();
    ctx.fillStyle = '#EEF1F4'; ctx.fillRect(ix, iy, iw, 56);
    for (let i = 0; i < 7; i++) box(ctx, ix + 16 + i * 54, iy + 14, 40, 28, 6, '#D6DBE1');
    const top = iy + 56, rowH = 40, colW = (iw - 56) / 6;
    ctx.fillStyle = '#F3F4F6'; ctx.fillRect(ix, top, iw, rowH); ctx.fillRect(ix, top, 56, ih);
    'ABCDEF'.split('').forEach((ch, c) => text(ctx, ch, ix + 56 + colW * c + colW / 2, top + rowH / 2, 20, COL.sub, 'center'));
    const nRows = Math.floor((ih - 56 - rowH - 44) / rowH);
    for (let r = 0; r < nRows; r++) {
      const ry = top + rowH * (r + 1);
      text(ctx, String(r + 1), ix + 28, ry + rowH / 2, 18, COL.sub, 'center');
      for (let c = 0; c < 6; c++) {
        text(ctx, SHEET[r % SHEET.length][c].toFixed(1), ix + 56 + colW * (c + 1) - 10, ry + rowH / 2, 19, '#374151', 'right');
      }
    }
    ctx.strokeStyle = '#E5E7EB'; ctx.lineWidth = 1;
    for (let r = 0; r <= nRows + 1; r++) { ctx.beginPath(); ctx.moveTo(ix, top + r * rowH); ctx.lineTo(ix + iw, top + r * rowH); ctx.stroke(); }
    for (let c = 0; c <= 6; c++) { ctx.beginPath(); ctx.moveTo(ix + 56 + c * colW, top); ctx.lineTo(ix + 56 + c * colW, top + (nRows + 1) * rowH); ctx.stroke(); }
    ctx.strokeStyle = COL.teal; ctx.lineWidth = 3;
    ctx.strokeRect(ix + 56 + colW * 2, top + rowH * 5, colW, rowH);
    ctx.fillStyle = '#F3F4F6'; ctx.fillRect(ix, iy + ih - 44, iw, 44);
    box(ctx, ix + 70, iy + ih - 40, 90, 36, 6, '#FFFFFF', '#D1D5DB', 1);
    text(ctx, '表1', ix + 115, iy + ih - 22, 18, COL.ink, 'center');
    text(ctx, '表2', ix + 205, iy + ih - 22, 18, COL.sub, 'center');
    ctx.restore();
    if (showTag) tag(ctx, '工作画面（程序绘制）', x + 16, y + 16);
  }

  // ---------- 看前方（B2） ----------
  const FP = {
    boss: { 1: [275, 470, 0.42], 2: [345, 585, 0.6], 3: [315, 820, 1.0], 4: [375, 1170, 1.8] },
    cleaner: { 1: [475, 470, 0.42], 2: [410, 585, 0.6], 3: [445, 820, 1.0] },
    juan: { near: [385, 820, 1.0], far: [375, 585, 0.6], door: [275, 470, 0.42] },
  };

  function door(ctx, x, y, w, h, color, open, label) {
    box(ctx, x - 6, y - 6, w + 12, h + 6, 6, '#8C877C');
    if (open) {
      ctx.fillStyle = '#50545C'; ctx.fillRect(x, y, w, h);
      poly(ctx, [[x, y], [x + w * 0.28, y + 14], [x + w * 0.28, y + h - 6], [x, y + h]], color);
    } else {
      ctx.fillStyle = color; ctx.fillRect(x, y, w, h);
      circle(ctx, x + w - 14, y + h * 0.55, 5, '#6B6B6B');
    }
    text(ctx, label, x + w / 2, y - 22, 18, COL.sub, 'center', true);
  }

  function sideDesk(ctx, x, y, w, h) {
    box(ctx, x, y, w, h, 6, '#CFC6B2', '#B4AA94', 1.5);
    box(ctx, x + w * 0.3, y - h * 0.9, w * 0.4, h * 0.85, 4, '#5B5F66');
  }

  // 正式图（B2）里各站位：[脚底 x, 脚底 y, 站直时身高]，单位是主画面坐标
  // 门口按门框高度定，近处的人站在显示器上沿前面一点
  const ARTPOS = {
    boss: { 1: [277, 628, 200], 2: [335, 700, 320], 3: [300, 860, 540], 4: [375, 1190, 900] },
    cleaner: { 1: [481, 628, 200], 2: [425, 700, 320], 3: [470, 860, 540] },
    juan: { near: [385, 860, 540], far: [380, 700, 320], door: [277, 628, 200] },
  };
  // 每个状态用设定图里的哪个姿势
  function artPose(w) {
    if (w.kind === 'boss') return w.phase === 'return' ? 4 : w.node === 4 ? 2 : w.node === 1 ? 1 : 0;
    return w.phase === 'return' ? 3 : w.node === 3 ? 1 : 0;
  }

  function drawFrontArt(ctx, g) {
    const M = ART.M, b2 = ART.get('b2'), b2o = ART.get('b2_open');
    const s = VIEW.w / M.b2.w;
    ctx.drawImage(b2, VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    // 只把开门图里门的那一块贴上来，拼出只开左门 / 只开右门 / 都开
    const patch = r => ctx.drawImage(b2o, r.x, r.y, r.w, r.h, VIEW.x + r.x * s, VIEW.y + r.y * s, r.w * s, r.h * s);
    if (b2o && (g.boss.node >= 1 || MY.Game.juanNode(g.juan) === 'door')) patch(M.b2.doorL);
    if (b2o && g.cleaner && g.cleaner.node >= 1) patch(M.b2.doorR);

    const list = [];
    for (const w of g.walkers) {
      const p = w.node > 0 && ARTPOS[w.kind][w.node];
      if (p) list.push({ kind: w.kind, x: p[0], y: p[1], h: p[2], pose: artPose(w), back: w.phase === 'return' });
    }
    const jn = MY.Game.juanNode(g.juan);
    // 卷王去告状：一路背对镜头走向老板办公室（R4 姿势 2）
    if (jn) { const p = ARTPOS.juan[jn]; list.push({ kind: 'juan', x: p[0], y: p[1], h: p[2], pose: 1, back: true }); }
    list.sort((a, b) => a.y - b.y).forEach(p => {
      const sp = ART.sprite(p.kind, p.pose);
      if (sp) drawSprite(ctx, sp, p.x, p.y, p.h);
      else person(ctx, p.x, p.y, p.h / 340, p.kind, { back: p.kind === 'juan' || p.back, label: { boss: '老板', cleaner: '保洁阿姨', juan: '卷王' }[p.kind] });
    });

    // 显示器那一条重新盖上：站到桌前的人，下半身在显示器后面
    const my = M.b2.monitorTop;
    ctx.drawImage(b2, 0, my, M.b2.w, M.b2.h - my, VIEW.x, VIEW.y + my * s, VIEW.w, (M.b2.h - my) * s);
  }

  function drawFront(ctx, g) {
    if (ART.get('b2')) return drawFrontArt(ctx, g);
    ctx.fillStyle = '#E2DDD3'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    ctx.fillStyle = '#F5F3EE'; ctx.fillRect(0, 150, 750, 110);
    box(ctx, 270, 180, 210, 18, 9, '#FFFBEA'); box(ctx, 300, 225, 150, 12, 6, '#FFFBEA');
    ctx.fillStyle = '#EFEBE2'; ctx.fillRect(215, 260, 320, 210);
    door(ctx, 230, 300, 90, 170, '#BFD8EE', g.boss.node >= 1, '老板办公室');
    door(ctx, 430, 300, 90, 170, '#C9A27E', !!(g.cleaner && g.cleaner.node >= 1), '茶水间');
    poly(ctx, [[215, 470], [535, 470], [750, 1010], [0, 1010]], '#E8E0CE');
    poly(ctx, [[0, 150], [215, 260], [215, 470], [0, 1010]], '#D8D2C4');
    poly(ctx, [[750, 150], [535, 260], [535, 470], [750, 1010]], '#D8D2C4');
    [[120, 450, 80, 36], [30, 570, 150, 62], [-30, 720, 210, 90]].forEach(d => {
      sideDesk(ctx, d[0], d[1], d[2], d[3]);
      sideDesk(ctx, 750 - d[0] - d[2], d[1], d[2], d[3]);
    });

    const list = [];
    for (const w of g.walkers) {
      if (w.node === 0) continue;
      const pos = FP[w.kind][w.node];
      if (!pos) continue;
      list.push({ kind: w.kind, x: pos[0], y: pos[1], s: pos[2], back: w.phase === 'return', label: w.kind === 'boss' ? '老板' : '保洁阿姨' });
    }
    const jn = MY.Game.juanNode(g.juan);
    if (jn) { const p = FP.juan[jn]; list.push({ kind: 'juan', x: p[0], y: p[1], s: p[2], back: true, label: '卷王' }); }
    list.sort((a, b) => a.y - b.y).forEach(p => person(ctx, p.x, p.y, p.s, p.kind, {
      back: p.back, label: p.label, mouth: p.kind === 'cleaner' ? 'smile' : 'flat',
    }));

    // 自己显示器的上沿
    ctx.fillStyle = '#4A4E57'; ctx.fillRect(0, 880, 750, 130);
    ctx.fillStyle = '#5B606A'; ctx.fillRect(0, 880, 750, 14);
    tag(ctx, 'B2 看前方', 16, VIEW.y + 16);
  }

  // ---------- 看旁边（B3） ----------
  // ---------- 看身后（B4）：手机前置摄像头 ----------
  // HR 站位：[脚底 x, 脚底 y, 站直时身高]。门口按后门门框高度定，越近越大
  const BACKPOS = { 1: [504, 655, 205], 2: [520, 745, 340], 3: [548, 872, 540], 4: [500, 1030, 760] };
  function hrPose(w) { return w.phase === 'return' ? 3 : w.node === 4 ? 2 : w.node === 1 ? 0 : 1; }

  function drawCameraFrame(ctx) {
    // 四角压暗 + 圆角边框，像手机前置摄像头的取景画面
    const grd = ctx.createRadialGradient(375, VIEW.y + VIEW.h / 2, 260, 375, VIEW.y + VIEW.h / 2, 620);
    grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = grd; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    box(ctx, VIEW.x + 14, VIEW.y + 14, VIEW.w - 28, VIEW.h - 28, 36, null, 'rgba(255,255,255,0.7)', 3);
    circle(ctx, 52, VIEW.y + 50, 9, '#E24B4A');
    text(ctx, '前置摄像头', 70, VIEW.y + 51, 20, '#FFFFFF', 'left', true);
  }

  function drawBackArt(ctx, g) {
    const M = ART.M, s = VIEW.w / M.b4.w;
    ctx.drawImage(ART.get('b4'), VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    const b4o = ART.get('b4_open'), d = M.b4.door;
    if (b4o && g.hr && g.hr.node >= 1) ctx.drawImage(b4o, d.x, d.y, d.w, d.h, VIEW.x + d.x * s, VIEW.y + d.y * s, d.w * s, d.h * s);
    const w = g.hr;
    if (w && w.node > 0) {
      const p = BACKPOS[w.node], sp = ART.sprite('hr', hrPose(w));
      if (sp) drawSprite(ctx, sp, p[0], p[1], p[2]);
    }
    const face = ART.get('b4_face');
    if (face) ctx.drawImage(face, VIEW.x, VIEW.y, VIEW.w, VIEW.h); // 小王的脸在最前面，挡住身后的 HR
    drawCameraFrame(ctx);
  }

  function drawBack(ctx, g) {
    if (ART.get('b4')) return drawBackArt(ctx, g);
    // 占位：过道 + 后门 + 小王的脸
    ctx.fillStyle = '#E2DDD3'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    poly(ctx, [[440, 650], [570, 650], [750, 1010], [250, 1010]], '#E8E0CE');
    door(ctx, 450, 420, 110, 230, '#C9A27E', !!(g.hr && g.hr.node >= 1), '后门');
    const w = g.hr;
    if (w && w.node > 0) {
      const p = BACKPOS[w.node];
      person(ctx, p[0], Math.min(p[1], 1000), p[2] / 340, 'boss', { back: w.phase === 'return', label: 'HR' });
    }
    person(ctx, 150, 1200, 1.6, 'player', { look: 1 });
    drawCameraFrame(ctx);
    tag(ctx, 'B4 看身后', 16, VIEW.y + 80);
  }

  // 正式图（B3）：B3-1 是底图，怀疑阶段变了就只把卷王那一块换掉
  function drawSideArt(ctx, g) {
    const M = ART.M.b3, s = VIEW.w / M.w;
    ctx.drawImage(ART.get('b3'), VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    const j = g.juan;
    let state = 'focus', label = '专心工作';
    if (!j || j.state !== 'seat') { state = 'empty'; label = '卷王去找老板了！'; }
    else if (j.s >= C.COUGH_AT) { state = 'phone'; label = '准备告状'; }
    else if (j.s >= C.SIDE_LOOK_AT) { state = 'look'; label = '斜眼看你'; }
    const p = M.patches[state];
    const im = p && ART.patch('b3', state);
    if (im) ctx.drawImage(im, VIEW.x + p.x * s, VIEW.y + p.y * s, p.w * s, p.h * s);
    // 状态标签和怀疑条放在隔板上
    const top = VIEW.y + M.partitionTop * s;
    ctx.font = font(28, true);
    const tw = ctx.measureText(label).width + 40;
    box(ctx, 375 - tw / 2, top + 10, tw, 50, 25, '#FFFFFF', COL.outline, 2);
    text(ctx, label, 375, top + 35, 28, COL.ink, 'center', true);
    if (j && j.state === 'seat') {
      text(ctx, '卷王怀疑', 40, top + 92, 22, '#FFFFFF', 'left', true);
      box(ctx, 150, top + 80, 560, 24, 12, 'rgba(255,255,255,0.6)');
      if (j.s > 0) box(ctx, 150, top + 80, Math.max(24, 560 * j.s / 100), 24, 12, j.s >= C.COUGH_AT ? COL.coral : COL.amber);
    }
  }

  function drawSide(ctx, g) {
    if (ART.get('b3')) return drawSideArt(ctx, g);
    ctx.fillStyle = '#ECE7DC'; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
    box(ctx, 60, 210, 280, 230, 10, '#CFE3F1', '#B9C4CC', 4);
    ctx.strokeStyle = '#B9C4CC'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(200, 210); ctx.lineTo(200, 440); ctx.stroke();
    box(ctx, 520, 600, 200, 130, 8, '#3F444D'); box(ctx, 560, 560, 160, 100, 8, '#4B515B');
    ['#FDE68A', '#FBCFE8', '#BFDBFE', '#FDE68A'].forEach((c, i) => box(ctx, 530 + i * 42, 610 + (i % 2) * 18, 34, 30, 3, c));
    for (let i = 0; i < 4; i++) box(ctx, 540 + i * 40, 760, 28, 44, 6, '#F4F1EA', '#9CA3AF', 2);
    const j = g.juan;
    let label = '';
    if (j && j.state === 'seat') {
      const st = j.s < C.SIDE_LOOK_AT ? 0 : j.s < C.COUGH_AT ? 1 : 2;
      person(ctx, 400, 1010, 1.25, 'juan', { look: st === 0 ? 1 : -1, brow: st > 0, mouth: st === 2 ? 'smirk' : 'flat', phone: st === 2 });
      label = ['专心工作', '斜眼看你', '准备告状'][st];
    } else {
      box(ctx, 330, 640, 150, 210, 34, '#8A8F98', '#5F646C', 3);
      label = '卷王去找老板了！';
    }
    ctx.fillStyle = '#C9D3C5'; ctx.fillRect(0, 830, 750, 180);
    ctx.fillStyle = '#B7C2B2'; ctx.fillRect(0, 830, 750, 12);
    ctx.font = font(30, true);
    const tw = ctx.measureText(label).width + 40;
    box(ctx, 375 - tw / 2, 880, tw, 56, 28, '#FFFFFF', COL.outline, 2);
    text(ctx, label, 375, 908, 30, COL.ink, 'center', true);
    if (j) {
      text(ctx, '卷王怀疑', 40, 975, 24, COL.ink, 'left', true);
      box(ctx, 160, 962, 540, 26, 13, '#E5E7EB');
      if (j.s > 0) box(ctx, 160, 962, Math.max(26, 540 * j.s / 100), 26, 13, j.s >= C.COUGH_AT ? COL.coral : COL.amber);
    }
    tag(ctx, 'B3 看旁边', 16, VIEW.y + 16);
  }

  // ---------- 周边预兆 ----------
  // 人影投在 B1 的桌面上（像定调效果图那样）。老板和阿姨的影子完全一样
  function drawDeskShadow(ctx, lvl) {
    const deskBottom = VIEW.y + ART.M.b1.deskBottom * VIEW.w / ART.M.b1.w;
    ctx.save();
    ctx.beginPath(); ctx.rect(VIEW.x, VIEW.y, VIEW.w, deskBottom - VIEW.y); ctx.clip();
    // 三层由大到小叠出柔和的边
    [[1.12, 0.35], [1.05, 0.35], [1, 0.45]].forEach(([k, a]) => {
      ctx.fillStyle = 'rgba(70,40,15,' + (lvl * a * 1.6) + ')';
      ctx.beginPath(); ctx.ellipse(375, VIEW.y + 120, 86 * k, 96 * k, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(375, deskBottom + 10, 255 * k, 140 * k, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(375 - 62 * k, VIEW.y + 190, 124 * k, deskBottom - VIEW.y - 190);
    });
    ctx.restore();
  }

  function drawPeripheral(ctx, g, onDesk) {
    const lvl = MY.Game.shadowLevel(g);
    if (lvl > 0 && onDesk) {
      drawDeskShadow(ctx, lvl);
    } else if (lvl > 0) {
      const grd = ctx.createLinearGradient(0, VIEW.y, 0, VIEW.y + 320);
      grd.addColorStop(0, 'rgba(20,22,30,' + lvl + ')');
      grd.addColorStop(1, 'rgba(20,22,30,0)');
      ctx.fillStyle = grd; ctx.fillRect(VIEW.x, VIEW.y, VIEW.w, 320);
      ctx.fillStyle = 'rgba(20,22,30,' + Math.min(0.85, lvl * 1.3) + ')';
      ctx.beginPath(); ctx.arc(375, VIEW.y + 40, 62, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(375, VIEW.y + 150, 190, 60, 0, Math.PI, 0); ctx.fill();
    }
    if (MY.Game.coughing(g)) {
      box(ctx, 576, 470, 150, 84, 22, '#FFFFFF', COL.outline, 3);
      poly(ctx, [[700, 548], [740, 590], [680, 552]], '#FFFFFF');
      text(ctx, '咳！', 651, 512, 40, COL.coral, 'center', true);
    }
  }

  // ---------- 小地图（开场、复盘） ----------
  const MAPBOX = {
    office: [20, 20, 180, 80, '老板办公室'],
    far: [235, 20, 180, 80, '走廊（远）'],
    pantry: [450, 20, 180, 80, '茶水间'],
    near: [235, 160, 180, 80, '走廊（近）'],
    desk: [235, 300, 180, 80, '你的工位'],
    juan: [450, 300, 180, 80, '卷王'],
    back: [20, 300, 180, 80, '后门'],
  };
  // 方框上半放名字，下半放角色圆点
  const MAPTOK = {
    boss: { 0: [110, 74], 1: [196, 74], 2: [290, 74], 3: [290, 214], 4: [290, 354] },
    cleaner: { 0: [540, 74], 1: [454, 74], 2: [360, 74], 3: [360, 214] },
    juan: { seat: [540, 354], near: [325, 214], far: [325, 74], door: [196, 46], away: [60, 74] },
    hr: { 0: [110, 354], 1: [192, 354], 2: [218, 354], 3: [252, 370], 4: [262, 336] },
    you: [370, 354],
  };
  const ROUTES = {
    boss: [[200, 60, 235, 60], [325, 100, 325, 160], [325, 240, 325, 300]],
    cleaner: [[450, 60, 415, 60], [325, 100, 325, 160]],
    juan: [[450, 330, 415, 220], [325, 160, 325, 100], [235, 60, 200, 60]],
    hr: [[200, 340, 235, 340]],
  };

  // d: { lv, boss:{node}, cleaner:{node}|null, juan:{state,t,walk}|null }
  function drawMap(ctx, ox, oy, sc, d, highlight) {
    ctx.save();
    ctx.translate(ox, oy); ctx.scale(sc, sc);
    box(ctx, 0, 0, 650, 400, 20, '#FFFFFF', COL.line, 2);
    const has = { office: 1, far: 1, near: 1, desk: 1, pantry: !!d.lv.cleaner, juan: !!d.lv.juan, back: !!d.lv.hr };
    Object.keys(MAPBOX).forEach(k => {
      if (!has[k]) return;
      const b = MAPBOX[k];
      const hot = k === 'desk' ? '#E1F5EE' : (k === 'office' || k === 'juan' || k === 'back') ? '#FAECE7' : '#F1EFE8';
      box(ctx, b[0], b[1], b[2], b[3], 12, hot, COL.line, 1.5);
      text(ctx, b[4], b[0] + b[2] / 2, b[1] + 22, 22, COL.ink, 'center', true);
    });
    ctx.strokeStyle = '#A8A398'; ctx.lineWidth = 3;
    const arrows = [[200, 60, 233, 60], [325, 100, 325, 158], [325, 240, 325, 298]];
    if (has.pantry) arrows.push([450, 60, 417, 60]);
    if (has.back) arrows.push([200, 340, 233, 340]);
    arrows.forEach(a => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[2], a[3]); ctx.stroke(); });
    if (highlight && ROUTES[highlight]) {
      ctx.strokeStyle = COL.amber; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ROUTES[highlight].forEach(a => { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(a[2], a[3]); ctx.stroke(); });
      if (highlight === 'cleaner') {
        ctx.strokeStyle = COL.coral; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(305, 255); ctx.lineTo(345, 285); ctx.moveTo(345, 255); ctx.lineTo(305, 285); ctx.stroke();
        text(ctx, '不会过来', 360, 270, 22, COL.coral, 'left', true);
      }
    }
    // 角色位置
    const tok = (pos, color, ch) => { circle(ctx, pos[0], pos[1], 22, color, '#fff', 3); text(ctx, ch, pos[0], pos[1], 21, '#fff', 'center', true); };
    tok(MAPTOK.you, COL.teal, '你');
    if (d.cleaner) tok(MAPTOK.cleaner[d.cleaner.node] || MAPTOK.cleaner[0], '#6F93B5', '姨');
    if (d.juan) {
      const jn = d.juan.state === 'report' ? (d.juan.t / d.juan.walk < 1 / 3 ? 'near' : d.juan.t / d.juan.walk < 2 / 3 ? 'far' : 'door') : d.juan.state === 'away' ? 'away' : 'seat';
      tok(MAPTOK.juan[jn], COL.purple, '卷');
    }
    if (d.hr) tok(MAPTOK.hr[d.hr.node] || MAPTOK.hr[0], '#4A4E69', 'HR');
    tok(MAPTOK.boss[d.boss.node] || MAPTOK.boss[0], COL.coral, '老');
    ctx.restore();
  }

  // ---------- 游戏画面 ----------
  function drawPlay(ctx, app, g, time) {
    const L = playLayout(g.lv);
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);

    // 主画面
    ctx.save();
    rr(ctx, VIEW.x, VIEW.y, VIEW.w, VIEW.h, 0); ctx.clip();
    if (g.peek === 'front') drawFront(ctx, g);
    else if (g.peek === 'side') drawSide(ctx, g);
    else if (g.peek === 'back') drawBack(ctx, g);
    else {
      if (g.hands === 'phone') drawPhone(ctx, g, 0, true, time);
      else {
        drawWork(ctx, VIEW, true);
        const p = g.handsDur ? 1 - g.handsT / g.handsDur : 1;
        if (g.hands === 'toKeyboard') drawPhone(ctx, g, p * 900, false, time);
        if (g.hands === 'toPhone') drawPhone(ctx, g, (1 - p) * 900, false, time);
      }
      drawPeripheral(ctx, g, g.hands === 'phone' && hasPhoneArt());
    }
    if (g.falseAlarmT > 0) drawFalseAlarm(ctx, g);
    ctx.restore();

    drawHUD(ctx, app, g, L);
    drawControls(ctx, app, g, L, time);
    drawToasts(ctx, g);
    drawHint(ctx, g, L, time);
    if (g.cutscene) drawCutscene(ctx, g);
    if (app.debug) drawDebug(ctx, g);
  }

  // E5：IT 给老板看流量图的过场（这段时间游戏暂停）
  function drawCutscene(ctx, g) {
    ctx.fillStyle = 'rgba(25,25,30,0.75)'; ctx.fillRect(0, 0, W, H);
    const e5 = ART.get('e5');
    if (e5) {
      ctx.save(); rr(ctx, 75, 300, 600, 600, 28); ctx.clip();
      ctx.drawImage(e5, 75, 300, 600, 600);
      ctx.restore();
    } else {
      box(ctx, 75, 300, 600, 600, 28, '#E9E4D8');
      tag(ctx, 'E5 IT 向老板告状', 90, 314);
    }
    box(ctx, 95, 318, 560, 96, 24, '#FFFFFF', COL.outline, 3);
    lines(ctx, 'IT：老板，有人流量爆了。', 375, 366, 32, COL.ink, 'center', true);
    text(ctx, '老板要过来了！', 375, 960, 36, '#FCD9A8', 'center', true);
  }

  function drawHUD(ctx, app, g, L) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, VIEW.y);
    const mins = C.START_MINUTES + Math.floor(g.t / C.DAY_SECONDS * C.GAME_MINUTES);
    const hh = Math.floor(mins / 60), mm = mins % 60;
    text(ctx, g.lv.name + '  ' + hh + ':' + String(mm).padStart(2, '0'), 40, 55, 36, COL.ink, 'left', true);
    if (MY.Game.inMeeting(g)) {
      box(ctx, 318, 36, 150, 42, 21, '#FAEEDA', COL.amber, 2);
      text(ctx, '老板开会中', 393, 57, 22, '#854F0B', 'center', true);
    } else text(ctx, '下班 18:00', 330, 57, 24, COL.sub, 'left');
    // 流量（周五起）：Wi-Fi 图标绿 → 黄 → 红
    const wl = MY.Game.wifiLevel(g);
    if (wl >= 0) {
      const wc = ['#1D9E75', COL.amber, '#E24B4A'][wl];
      ctx.save(); ctx.strokeStyle = wc; ctx.lineWidth = 5; ctx.lineCap = 'round';
      [30, 20, 10].forEach(r => { ctx.beginPath(); ctx.arc(600, 72, r, Math.PI * 1.25, Math.PI * 1.75); ctx.stroke(); });
      ctx.restore();
      circle(ctx, 600, 70, 4, wc);
      if (wl === 2) text(ctx, '!', 626, 50, 26, '#E24B4A', 'center', true);
    }
    box(ctx, L.pause.x, L.pause.y, L.pause.w, L.pause.h, 18, '#E6E1D5');
    box(ctx, L.pause.x + 27, L.pause.y + 20, 10, 34, 3, COL.ink);
    box(ctx, L.pause.x + 45, L.pause.y + 20, 10, 34, 3, COL.ink);
    app.buttons.push({ id: 'pause', rect: L.pause });

    const bx = 40, by = 104, bw = 500, bh = 24;
    const maxV = g.lv.stars[2];
    box(ctx, bx, by, bw, bh, 12, '#E2DCCF');
    const f = Math.min(1, g.moyu / maxV);
    if (f > 0) box(ctx, bx, by, Math.max(bh, bw * f), bh, 12, COL.teal);
    g.lv.stars.forEach((v, i) => {
      const x = bx + bw * (v / maxV);
      ctx.fillStyle = COL.ink; ctx.fillRect(Math.min(x, bx + bw - 3), by - 6, 3, bh + 12);
      text(ctx, '★'.repeat(i + 1), Math.min(x, bx + bw - 10), by - 16, 16, g.moyu >= v ? COL.amber : COL.faint, 'center');
    });
    text(ctx, '摸鱼 ' + Math.floor(g.moyu) + ' / ' + g.lv.target, 710, by + bh / 2, 28, COL.ink, 'right', true);
  }

  function drawControls(ctx, app, g, L, time) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, VIEW.y + VIEW.h, W, H - VIEW.y - VIEW.h);
    const peekName = { front: '看前方', side: '看旁边', back: '看身后' };
    Object.keys(L.peeks).forEach(dir => {
      const r = L.peeks[dir];
      const on = g.peek === dir;
      box(ctx, r.x, r.y, r.w, r.h, 26, on ? '#2F4B6E' : '#FFFFFF', '#2F4B6E', 3);
      text(ctx, '按住', r.x + r.w / 2, r.y + 34, 22, on ? '#CFE0F5' : COL.sub, 'center');
      text(ctx, peekName[dir], r.x + r.w / 2, r.y + 74, 36, on ? '#FFFFFF' : '#2F4B6E', 'center', true);
    });
    const t = L.toggle;
    const label = { phone: '切回工作', toKeyboard: '收手机中…', keyboard: '继续摸鱼', toPhone: '掏手机中…' }[g.hands];
    const fill = g.hands === 'phone' ? COL.blue : g.hands === 'keyboard' ? COL.teal : '#9CA3AF';
    box(ctx, t.x, t.y, t.w, t.h, 30, fill);
    if (app.ui.dragOverToggle) box(ctx, t.x - 6, t.y - 6, t.w + 12, t.h + 12, 34, null, COL.amber, 6);
    text(ctx, label, t.x + t.w / 2, t.y + t.h / 2, 42, '#FFFFFF', 'center', true);
  }

  function drawToasts(ctx, g) {
    g.toasts.forEach((t, i) => {
      ctx.font = font(28, true);
      const w = ctx.measureText(t.text).width + 48;
      const a = Math.min(1, t.t * 3);
      ctx.globalAlpha = a;
      box(ctx, 375 - w / 2, 190 + i * 70, w, 56, 28, 'rgba(40,40,46,0.88)');
      text(ctx, t.text, 375, 218 + i * 70, 28, '#FFFFFF', 'center', true);
      ctx.globalAlpha = 1;
    });
  }

  function hintRect(h, L) {
    if (!h || !h.target) return null;
    if (h.target === 'toggle') return L.toggle;
    if (h.target === 'phone') return L.phone;
    return L.peeks[h.target] || null;
  }

  function drawHint(ctx, g, L, time) {
    const h = g.hint;
    if (!h) return;
    const r = hintRect(h, L);
    if (g.frozen) {
      ctx.beginPath();
      ctx.rect(0, 0, W, H);
      if (r) rr(ctx, r.x - 8, r.y - 8, r.w + 16, r.h + 16, 30, true); // 挖出要点的按钮
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fill('evenodd');
    }
    if (r) {
      const p = pulse(time);
      ctx.globalAlpha = 0.5 + 0.5 * p;
      box(ctx, r.x - 8, r.y - 8, r.w + 16, r.h + 16, 30, null, COL.amber, 6);
      ctx.globalAlpha = 1;
      if (h.target === 'phone') {
        const yy = r.y + r.h * 0.75 - ((time * 260) % 260);
        circle(ctx, r.x + r.w / 2, yy, 34, 'rgba(239,159,39,0.85)', '#FFFFFF', 4);
      } else {
        circle(ctx, r.x + r.w / 2 + 60, r.y + r.h / 2 + 10 + p * 10, 32, 'rgba(239,159,39,0.9)', '#FFFFFF', 4);
      }
    }
    // 指向按钮时放在按钮上方；其他情况放在画面顶部，不挡住正在看的人
    const by = (h.target === 'phone' || !r) ? 250 : 900;
    const n = h.text.split('\n').length;
    const bh = 40 + n * 46;
    box(ctx, 50, by - bh / 2, 650, bh, 26, '#FFFFFF', COL.amber, 4);
    lines(ctx, h.text, 375, by, 32, COL.ink, 'center', true, 46);
  }

  function drawFalseAlarm(ctx, g) {
    const a = Math.min(1, g.falseAlarmT * 3);
    ctx.globalAlpha = a;
    const e2 = ART.get('e2');
    if (e2) {
      // E2：阿姨从右下角探出来竖大拇指
      const M = ART.M.e2, h = 600, w = h * M.w / M.h;
      ctx.drawImage(e2, VIEW.x + VIEW.w - w + 10, VIEW.y + VIEW.h - h, w, h);
      box(ctx, 40, 500, 300, 90, 24, '#FFFFFF', COL.outline, 3);
      poly(ctx, [[330, 528], [372, 520], [330, 556]], '#FFFFFF');
      text(ctx, '哟，真努力！', 190, 545, 36, COL.ink, 'center', true);
      ctx.globalAlpha = 1;
      return;
    }
    person(ctx, 640, 1010, 1.35, 'cleaner', { cart: false, mouth: 'smile' });
    box(ctx, 250, 470, 320, 90, 24, '#FFFFFF', COL.outline, 3);
    text(ctx, '哟，真努力！', 410, 515, 36, COL.ink, 'center', true);
    tag(ctx, 'E2 阿姨夸你', 16, VIEW.y + 56);
    ctx.globalAlpha = 1;
  }

  function drawDebug(ctx, g) {
    const b = g.boss, c = g.cleaner, j = g.juan;
    const rows = [
      't ' + g.t.toFixed(1) + '  hands ' + g.hands + '  peek ' + g.peek + (g.frozen ? '  FROZEN' : ''),
      'boss ' + b.phase + ' n' + b.node + ' w' + b.wait.toFixed(1) + (b.urgent ? ' U' : '') + (b.pendingUrgent ? ' P' : ''),
      c ? 'cleaner ' + c.phase + ' n' + c.node + ' w' + c.wait.toFixed(1) : '',
      j ? 'juan ' + j.state + ' s' + j.s.toFixed(0) : '',
      'tut ' + (g.tut ? g.tut.day + ':' + g.tut.step : '-'),
    ];
    box(ctx, 10, 160, 470, 150, 8, 'rgba(0,0,0,0.6)');
    rows.forEach((s, i) => text(ctx, s, 20, 180 + i * 28, 18, '#9FE1CB', 'left'));
  }

  // ---------- 被抓（E1） ----------
  function drawCaught(ctx, app, g) {
    ctx.fillStyle = 'rgba(25,25,30,0.82)'; ctx.fillRect(0, 0, W, H);
    const byHR = g.caught.by === 'hr';
    const line = byHR ? '小王，方便来 HR 这边聊聊吗？' : '小王，来我办公室一下。';
    const e1 = ART.get(byHR ? 'e4' : 'e1');
    if (e1) {
      // E1 / E4 占上半屏，最上面那条留白放台词
      ctx.drawImage(e1, 0, 0, W, W);
      box(ctx, 50, 34, 650, 104, 28, '#FFFFFF', COL.outline, 3);
      text(ctx, line, 375, 86, byHR ? 34 : 40, COL.ink, 'center', true);
      text(ctx, '复盘：被抓时大家在哪', 375, 786, 28, '#FFFFFF', 'center', true);
      drawMap(ctx, 164, 810, 0.65, g.caught.snap, null);
      if (!g.reviveUsed) {
        button(ctx, app, 'revive', { x: 60, y: 1086, w: 630, h: 96 }, '“我刚在查资料”  复活一次', { fill: COL.amber, size: 32 });
        text(ctx, '正式版这里看激励视频', 375, 1198, 20, '#C9C4B8', 'center');
      }
      button(ctx, app, 'retry', { x: 60, y: 1222, w: 300, h: 88 }, '认栽，重来', { fill: '#FFFFFF', color: COL.ink, size: 30 });
      button(ctx, app, 'menu', { x: 390, y: 1222, w: 300, h: 88 }, '回日历', { fill: '#FFFFFF', color: COL.ink, size: 30 });
      return;
    }
    ctx.save();
    rr(ctx, 0, 0, W, 660, 0); ctx.clip();
    person(ctx, 375, 1010, 2.3, 'boss', { mouth: 'smirk', brow: true });
    ctx.restore();
    ctx.fillStyle = '#4A4E57'; ctx.fillRect(0, 600, 750, 70);
    box(ctx, 60, 120, 630, 110, 28, '#FFFFFF', COL.outline, 3);
    text(ctx, line, 375, 175, byHR ? 34 : 40, COL.ink, 'center', true);
    tag(ctx, byHR ? 'E4 被 HR 抓到' : 'E1 被老板抓到', 16, 20);
    text(ctx, '复盘：被抓时大家在哪', 375, 712, 28, '#FFFFFF', 'center', true);
    drawMap(ctx, 148, 740, 0.7, g.caught.snap, null);
    if (!g.reviveUsed) {
      button(ctx, app, 'revive', { x: 60, y: 1050, w: 630, h: 104 }, '“我刚在查资料”  复活一次', { fill: COL.amber, size: 34 });
      text(ctx, '正式版这里看激励视频', 375, 1172, 20, '#C9C4B8', 'center');
    }
    button(ctx, app, 'retry', { x: 60, y: 1196, w: 300, h: 96 }, '认栽，重来', { fill: '#FFFFFF', color: COL.ink, size: 32 });
    button(ctx, app, 'menu', { x: 390, y: 1196, w: 300, h: 96 }, '回日历', { fill: '#FFFFFF', color: COL.ink, size: 32 });
  }

  // ---------- 菜单 ----------
  function drawMenu(ctx, app, save) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
    text(ctx, '带薪摸鱼', 375, 190, 92, COL.ink, 'center', true);
    text(ctx, ART.M ? '原型 · 第一周' : '占位图原型 · 第一周', 375, 275, 30, COL.sub, 'center');
    text(ctx, '摸鱼币 ' + save.coins, 375, 335, 30, COL.amber, 'center', true);
    const days = MY.LEVELS.map((lv, i) => ({ name: lv.name, idx: i })).concat(MY.FUTURE_DAYS.map(n => ({ name: n, idx: -1 })));
    days.forEach((d, i) => {
      const c = i % 3, r = Math.floor(i / 3);
      const rect = { x: 45 + c * 230, y: 400 + r * 250, w: 200, h: 220 };
      const open = d.idx >= 0 && d.idx < save.unlocked;
      box(ctx, rect.x, rect.y, rect.w, rect.h, 26, open ? '#FFFFFF' : '#E6E1D5', open ? COL.ink : COL.line, open ? 3 : 2);
      text(ctx, d.name, rect.x + rect.w / 2, rect.y + 70, 44, open ? COL.ink : COL.faint, 'center', true);
      if (d.idx < 0) text(ctx, '敬请期待', rect.x + rect.w / 2, rect.y + 150, 24, COL.faint, 'center');
      else if (!open) text(ctx, '未解锁', rect.x + rect.w / 2, rect.y + 150, 26, COL.faint, 'center');
      else {
        const st = save.stars[d.idx + 1] || 0;
        text(ctx, '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st), rect.x + rect.w / 2, rect.y + 145, 36, COL.amber, 'center');
        if (!save.cleared[d.idx + 1]) text(ctx, '新', rect.x + rect.w - 30, rect.y + 30, 24, COL.coral, 'center', true);
        app.buttons.push({ id: 'day:' + d.idx, rect });
      }
    });
    button(ctx, app, 'vibrate', { x: 60, y: 940, w: 300, h: 90 }, '震动：' + (save.vibrate ? '开' : '关'), { fill: '#FFFFFF', color: COL.ink, size: 30, stroke: COL.line });
    button(ctx, app, 'reset', { x: 390, y: 940, w: 300, h: 90 }, '清空存档', { fill: '#FFFFFF', color: COL.ink, size: 30, stroke: COL.line });
    lines(ctx, '低头摸鱼时看不见周围，抬头看周围时没在摸鱼。\n有人走到你桌前那一刻，手里不能拿着手机。\n\n双指轻点屏幕（电脑上按 B）= 老板键', 375, 1170, 26, COL.sub, 'center');
  }

  // ---------- 开场 ----------
  function drawIntro(ctx, app, lv, activity) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
    button(ctx, app, 'menu', { x: 30, y: 36, w: 130, h: 70 }, '返回', { fill: '#FFFFFF', color: COL.ink, size: 28, stroke: COL.line });
    text(ctx, lv.name, 375, 190, 76, COL.ink, 'center', true);
    text(ctx, '今日目标：摸鱼值 ' + lv.target, 375, 272, 34, COL.teal, 'center', true);
    drawMap(ctx, 50, 320, 1, {
      lv, boss: { node: 0 }, cleaner: lv.cleaner ? { node: 0 } : null,
      hr: lv.hr ? { node: 0 } : null, juan: lv.juan ? { state: 'seat' } : null,
    }, lv.newRoute);
    // 说明文字太长时自动缩小字号，不超出屏幕
    ctx.font = font(28);
    const widest = Math.max.apply(null, lv.intro.split('\n').map(l => ctx.measureText(l).width));
    lines(ctx, lv.intro, 375, 800, Math.min(28, Math.floor(28 * 680 / widest)), COL.ink, 'center');
    if (lv.activities.length > 1) {
      text(ctx, '今天怎么摸鱼？', 375, 890, 28, COL.sub, 'center');
      const n = lv.activities.length, cw = (630 - 20 * (n - 1)) / n;
      lv.activities.forEach((id, i) => {
        const a = MY.ACTIVITIES[id];
        const r = { x: 60 + i * (cw + 20), y: 920, w: cw, h: 130 };
        const on = activity === id;
        box(ctx, r.x, r.y, r.w, r.h, 24, on ? '#E1F5EE' : '#FFFFFF', on ? COL.teal : COL.line, on ? 4 : 2);
        text(ctx, a.name, r.x + r.w / 2, r.y + 45, n > 2 ? 30 : 34, on ? COL.teal : COL.ink, 'center', true);
        text(ctx, a.desc, r.x + r.w / 2, r.y + 95, n > 2 ? 17 : 20, COL.sub, 'center');
        app.buttons.push({ id: 'act:' + id, rect: r });
      });
    }
    button(ctx, app, 'start', { x: 60, y: 1150, w: 630, h: 120 }, '开始上班', { fill: COL.teal, size: 44 });
  }

  // ---------- 结算（E3 / E7 / S2） ----------
  function drawResult(ctx, app, info, save) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
    const win = info.result === 'win';
    text(ctx, win ? '下班！' : '认真工作了一下午，血亏', 375, 120, win ? 80 : 48, win ? COL.teal : COL.coral, 'center', true);
    const ill = ART.get(win ? 'e3' : 'e7');
    if (ill) {
      ctx.save(); rr(ctx, 75, 180, 600, 300, 24); ctx.clip();
      ctx.drawImage(ill, 75, 180, 600, 300);
      ctx.restore();
      box(ctx, 75, 180, 600, 300, 24, null, COL.line, 2);
    } else {
      box(ctx, 75, 180, 600, 300, 24, '#E9E4D8', COL.line, 2);
      if (win) {
        circle(ctx, 560, 260, 46, '#F6B26B');
        person(ctx, 300, 470, 0.85, 'player', { mouth: 'smile' });
      } else {
        person(ctx, 280, 470, 0.85, 'player', { mouth: 'flat' });
        person(ctx, 470, 470, 0.85, 'boss', { mouth: 'smile' });
      }
      tag(ctx, win ? 'E3 下班过关' : 'E7 认真工作了一下午', 90, 194);
    }
    const st = info.stars;
    [0, 1, 2].forEach(i => text(ctx, i < st ? '★' : '☆', 285 + i * 90, 555, 72, i < st ? COL.amber : COL.faint, 'center'));
    text(ctx, '摸鱼值 ' + Math.floor(info.moyu) + ' / 目标 ' + info.target, 375, 635, 32, COL.ink, 'center', true);

    // 收益卡
    const card = { x: 60, y: 680, w: 630, h: 250 };
    box(ctx, card.x, card.y, card.w, card.h, 26, '#FFFFFF', COL.ink, 3);
    tag(ctx, 'S2 分享卡', card.x + 14, card.y + 14);
    text(ctx, info.levelName + ' · 带薪摸鱼 ' + info.minutes + ' 分钟', 375, card.y + 80, 36, COL.ink, 'center', true);
    if (save.salary > 0) {
      text(ctx, '= 白赚 ¥' + info.income.toFixed(1), 375, card.y + 140, 48, COL.coral, 'center', true);
    } else {
      button(ctx, app, 'salary', { x: 120, y: card.y + 110, w: 510, h: 62 }, '输入月薪，算算带薪收益 ›', { fill: '#FFF4E0', color: '#B45309', size: 28, radius: 18 });
    }
    text(ctx, '险些被抓 ' + info.closeCalls + ' 次 · 被阿姨夸 ' + info.falseAlarms + ' 次' + (info.revived ? ' · 查过资料' : ''), 375, card.y + 210, 24, COL.sub, 'center');
    text(ctx, win ? '+' + info.coins + ' 摸鱼币' : '没摸够，不发摸鱼币', 375, 965, 28, win ? COL.amber : COL.sub, 'center', true);

    if (info.hasNext) {
      button(ctx, app, 'next', { x: 60, y: 1010, w: 630, h: 110 }, '下一天', { fill: COL.teal, size: 42 });
    } else {
      button(ctx, app, 'retry', { x: 60, y: 1010, w: 630, h: 110 }, '再来一次', { fill: COL.teal, size: 42 });
    }
    if (info.hasNext) button(ctx, app, 'retry', { x: 60, y: 1140, w: 300, h: 90 }, '再来一次', { fill: '#FFFFFF', color: COL.ink, size: 30, stroke: COL.line });
    else button(ctx, app, 'copy', { x: 60, y: 1140, w: 300, h: 90 }, '复制战绩', { fill: '#FFFFFF', color: COL.ink, size: 30, stroke: COL.line });
    button(ctx, app, 'menu', { x: 390, y: 1140, w: 300, h: 90 }, '回日历', { fill: '#FFFFFF', color: COL.ink, size: 30, stroke: COL.line });
    if (info.hasNext) button(ctx, app, 'copy', { x: 255, y: 1248, w: 240, h: 64 }, '复制战绩', { fill: 'rgba(0,0,0,0)', color: COL.sub, size: 26 });
  }

  // ---------- 覆盖层 ----------
  function drawPause(ctx, app) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, H);
    box(ctx, 115, 430, 520, 440, 30, '#FFFFFF');
    text(ctx, '已暂停', 375, 500, 48, COL.ink, 'center', true);
    button(ctx, app, 'resume', { x: 165, y: 560, w: 420, h: 100 }, '继续', { fill: COL.teal, size: 38 });
    button(ctx, app, 'quit', { x: 165, y: 690, w: 420, h: 100 }, '回日历', { fill: '#FFFFFF', color: COL.ink, size: 34, stroke: COL.line });
    text(ctx, '双指轻点（电脑上按 B）= 老板键', 375, 830, 22, COL.sub, 'center');
  }
  function drawCountdown(ctx, n) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, 0, W, H);
    circle(ctx, 375, 600, 110, 'rgba(255,255,255,0.92)');
    text(ctx, String(n), 375, 604, 120, COL.ink, 'center', true);
  }
  function drawBossKey(ctx) {
    drawWork(ctx, { x: 0, y: 0, w: W, h: H }, false);
    text(ctx, '双指轻点 / 按 B 返回', 375, H - 70, 18, '#D1D5DB', 'center');
  }

  // ---------- 封面（S3） ----------
  function drawCover(ctx, app, time) {
    ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H);
    const s3 = ART.get('s3');
    if (s3) ctx.drawImage(s3, 0, 0, W, H);
    ctx.save();
    ctx.font = font(110, true); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.lineWidth = 16; ctx.strokeStyle = '#FFFFFF';
    ctx.strokeText('带薪摸鱼', 375, 200);
    ctx.fillStyle = COL.ink; ctx.fillText('带薪摸鱼', 375, 200);
    ctx.restore();
    ctx.globalAlpha = 0.6 + 0.4 * pulse(time, 4);
    box(ctx, 175, 1170, 400, 92, 46, 'rgba(255,255,255,0.92)', COL.outline, 3);
    text(ctx, '点击开始上班', 375, 1216, 36, COL.ink, 'center', true);
    ctx.globalAlpha = 1;
    app.buttons.push({ id: 'cover', rect: { x: 0, y: 0, w: W, h: H } });
  }

  MY.Render = {
    drawCover,
    playLayout, drawPlay, drawCaught, drawMenu, drawIntro, drawResult, drawPause, drawCountdown, drawBossKey,
    VIEW, PHONE,
  };
})();
