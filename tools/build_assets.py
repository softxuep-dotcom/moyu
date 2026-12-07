"""把 art/ 里 ChatGPT 出的原图处理成游戏用的素材，输出到 public/assets/，并生成 src/assets-manifest.json。

用法：在项目根目录运行  python tools/build_assets.py
换图时只改下面 SOURCES 里的文件名，再跑一遍。
"""
import json
import os

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ART = os.path.join(ROOT, "art")
OUT = os.path.join(ROOT, "public", "assets")
MANIFEST = os.path.join(ROOT, "src", "assets-manifest.json")

# 主画面区域的宽高比（设计分辨率 750×860）
VIEW_ASPECT = 750 / 860

# 美术编号 → art/ 里的原图
SOURCES = {
    "b1": "桌下摸鱼视角.png",
    "b1_hand": "灰袖双手握住亮绿手机.png",
    "b2": "无人办公室双门.png",
    "b2_open": "办公室双门半开.png",
    "p1a": "橘猫推杯、热汤面与墨镜柴犬.png",
    "p1b": "落日、跳舞小人和彩虹皂.png",
    "e1": "老板抓包，勾手示意.png",
    "e2": "保洁阿姨竖起大拇指.png",
    "e3": "六点下班伸懒腰.png",
    "e7": "傍晚文件山前的疲惫小王.png",
    "r1": "老板五连姿态设定图.png",
    "r2": "小王摸鱼四连.png",
    "r3": "保洁阿姨清扫四连.png",
    "s1": "显示器后的小鱼.png",
    "s2": "橙鱼奶茶办公桌.png",
    "s3": "办公室摸鱼现场.png",
    # ---- 第二批 ----
    "r4": "职场男职员三连姿态.png",
    "b3": "侧身专注办公.png",
    "b3_2": "侧身凝视的打字员工.png",
    "b3_3": "办公桌前直视镜头的年轻职员.png",
    "r5": "R5职场HR四姿态角色图.png",
    "b4": "空荡办公室与关闭后门.png",
    "b4_open": "办公室半掩木门露出走廊一角.png",
    "b4_face": "半张困倦脸的自拍叠层.png",
    "e4": "被HR发现的惊慌自拍.png",
    "r6": "耳机IT小哥与红色飙升图表.png",
    "e5": "IT向老板展示飙升流量图.png",
    "p2": "三联屏像素游戏合集.png",
    # ---- 第三批 ----
    "e8": "微笑员工递上文件山.png",
}


def load(key, mode="RGBA"):
    return Image.open(os.path.join(ART, SOURCES[key])).convert(mode)


def save_jpg(im, name, quality=82):
    im.convert("RGB").save(os.path.join(OUT, name), quality=quality, optimize=True, progressive=True)
    return "assets/" + name


def save_png(im, name, colors=200):
    """透明图量化成调色板 PNG：扁平卡通风格基本看不出差别，体积小很多。"""
    q = im.quantize(colors=colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    q.save(os.path.join(OUT, name), optimize=True)
    return "assets/" + name


def crop_view(im):
    """方图裁成主画面比例：左右等量裁掉。返回裁好的图和左边裁掉的像素数。"""
    w, h = im.size
    cw = round(h * VIEW_ASPECT)
    x0 = (w - cw) // 2
    return im.crop((x0, 0, x0 + cw, h)), x0


def alpha_bbox(a, thr=16):
    ys, xs = np.nonzero(a > thr)
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def slice_sheet(im, expected=None, min_gap=6, min_width=70):
    """按透明的竖缝把设定图切成单个姿势。太窄的碎块（动作线、汗滴）并进最近的姿势。"""
    a = np.asarray(im.getchannel("A"))
    col = (a > 16).sum(axis=0)
    runs, start = [], None
    for x, v in enumerate(col):
        if v > 0 and start is None:
            start = x
        if v == 0 and start is not None:
            runs.append([start, x])
            start = None
    if start is not None:
        runs.append([start, len(col)])
    merged = []
    for r in runs:
        if merged and r[0] - merged[-1][1] < min_gap:
            merged[-1][1] = r[1]
        else:
            merged.append(r)
    big = [r for r in merged if r[1] - r[0] >= min_width]
    for r in merged:
        if r[1] - r[0] >= min_width:
            continue
        cx = (r[0] + r[1]) / 2
        near = min(big, key=lambda b: abs((b[0] + b[1]) / 2 - cx))
        near[0], near[1] = min(near[0], r[0]), max(near[1], r[1])
    # 两个姿势挨在一起没有透明缝时，在中间那段找不透明像素最少的一列切开
    if expected and len(big) < expected:
        widths = sorted(r[1] - r[0] for r in big)
        typical = widths[len(widths) // 2]
        split = []
        for r in big:
            w = r[1] - r[0]
            n = max(1, round(w / typical)) if w > typical * 1.5 else 1
            if n == 1:
                split.append(r)
                continue
            edges = [r[0]]
            for k in range(1, n):
                guess = r[0] + w * k // n
                lo, hi = guess - w // (3 * n), guess + w // (3 * n)
                cut = lo + int(np.argmin(col[lo:hi]))
                edges.append(cut)
            edges.append(r[1])
            split += [[edges[i], edges[i + 1]] for i in range(n)]
        big = split
    poses = []
    for x0, x1 in big:
        bx0, by0, bx1, by1 = alpha_bbox(a[:, x0:x1])
        poses.append(im.crop((x0 + bx0, by0, x0 + bx1, by1)))
    return poses


def diff_dense(a, b, k=31, thr=0.25):
    """两张"只改了一部分"的图：找出成片变化的区域。轮廓线上零星的 1–2 像素抖动会被 k×k 的密度平滑过滤掉。"""
    diff = np.abs(np.asarray(a).astype(int) - np.asarray(b).astype(int)).sum(axis=2) > 60
    ii = np.pad(diff.astype(np.int32), ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    h, w = diff.shape
    ys, xs = np.arange(h), np.arange(w)
    yl, yh = np.clip(ys - k // 2, 0, h), np.clip(ys + k // 2 + 1, 0, h)
    xl, xh = np.clip(xs - k // 2, 0, w), np.clip(xs + k // 2 + 1, 0, w)
    dens = (ii[yh][:, xh] - ii[yl][:, xh] - ii[yh][:, xl] + ii[yl][:, xl]) / (k * k)
    return dens > thr


def door_rect(dense, lo, hi):
    """在 [lo, hi) 这几列里找门：只取变化最密的那一段连续的列（旁边绿植、工位的细微差别不算）。"""
    colsum = dense[:, lo:hi].sum(axis=0)
    peak = int(np.argmax(colsum))
    cx0 = cx1 = peak
    while cx0 > 0 and colsum[cx0 - 1] > colsum[peak] * 0.08:
        cx0 -= 1
    while cx1 < len(colsum) - 1 and colsum[cx1 + 1] > colsum[peak] * 0.08:
        cx1 += 1
    ys = np.nonzero(dense[:, lo + cx0: lo + cx1 + 1].any(axis=1))[0]
    return {"x": lo + cx0 - 4, "y": int(ys.min()) - 4, "w": cx1 - cx0 + 9, "h": int(ys.max() - ys.min()) + 9}


def slice_panels(im, screen_aspect):
    """P1 / P2 这种用白线隔开的三格图：切成三张，再裁成手机屏幕的比例。"""
    lum = np.asarray(im).astype(int).sum(axis=2)
    white_cols = np.nonzero((lum > 720).mean(axis=0) > 0.9)[0]
    cuts = [0]
    for x in white_cols:
        if x - cuts[-1] > 100:
            cuts.append(int(x))
    cuts = (cuts[:3] + [im.width]) if len(cuts) >= 3 else [0, im.width // 3, im.width * 2 // 3, im.width]
    panels = []
    for i in range(3):
        panel = im.crop((cuts[i], 0, cuts[i + 1], im.height))
        pl = np.asarray(panel).astype(int).sum(axis=2)
        keep = np.nonzero((pl < 720).mean(axis=0) > 0.5)[0]
        panel = panel.crop((int(keep.min()), 0, int(keep.max()) + 1, panel.height))
        ph = round(panel.width / screen_aspect)
        if ph < panel.height:
            y0 = (panel.height - ph) // 2
            panel = panel.crop((0, y0, panel.width, y0 + ph))
        panels.append(panel)
    return panels


def chroma_key_green(im):
    """把手机绿屏抠成透明。屏幕内容由程序画在手的下面，拇指就能盖住屏幕边。"""
    arr = np.asarray(im).astype(np.int32).copy()
    r, g, b, a = arr[..., 0], arr[..., 1], arr[..., 2], arr[..., 3]
    greenness = g - np.maximum(r, b)
    full = greenness > 70
    edge = (greenness > 25) & ~full
    a[full] = 0
    a[edge] = (a[edge] * (70 - greenness[edge]) / 45).astype(np.int32)
    g[edge] = np.maximum(r[edge], b[edge])  # 去掉边缘的绿色溢色
    arr[..., 1], arr[..., 3] = g, a
    return Image.fromarray(arr.astype(np.uint8), "RGBA")


def main():
    os.makedirs(OUT, exist_ok=True)
    m = {}

    # ---- B1 桌面背景 + 手拿手机 ----
    b1_full = load("b1", "RGB")
    b1, _ = crop_view(b1_full)
    m["b1"] = {"src": save_jpg(b1, "b1.jpg"), "w": b1.width, "h": b1.height}
    # 桌沿：画面中间一段，从上往下第一行明显变暗的位置。人影只投在桌面上
    arr = np.asarray(b1).astype(int)
    center = arr[:, b1.width // 3: b1.width * 2 // 3].mean(axis=1).sum(axis=1)
    m["b1"]["deskBottom"] = int(next(y for y in range(b1.height // 5, b1.height) if center[y] < 300))

    hand_raw = load("b1_hand").resize(b1_full.size, Image.LANCZOS)
    rgba = np.asarray(hand_raw).astype(int)
    green = (rgba[..., 1] > 150) & (rgba[..., 0] < 120) & (rgba[..., 2] < 120) & (rgba[..., 3] > 128)
    ys, xs = np.nonzero(green)
    hand, hx0 = crop_view(chroma_key_green(hand_raw))
    screen = {"x": int(xs.min()) - hx0, "y": int(ys.min()),
              "w": int(xs.max() - xs.min()) + 1, "h": int(ys.max() - ys.min()) + 1}
    m["b1_hand"] = {"src": save_png(hand, "b1_hand.png"), "w": hand.width, "h": hand.height, "screen": screen}

    # ---- B2 看前方：关门图 + 开门图（程序只截门的部分来拼） ----
    b2, _ = crop_view(load("b2", "RGB"))
    b2o, _ = crop_view(load("b2_open", "RGB").resize(load("b2", "RGB").size))
    dense = diff_dense(b2, b2o)
    W = b2.width
    doors = {"left": door_rect(dense, 0, W // 2), "right": door_rect(dense, W // 2, W)}
    # 显示器上沿：画面正中那一列，从下往上第一次碰到浅色地板的位置
    lum = np.asarray(b2).astype(int).sum(axis=2)[:, W // 2]
    mon_top = next(y for y in range(b2.height - 1, b2.height // 2, -1) if lum[y] > 550 and lum[y - 3] > 550)
    m["b2"] = {"src": save_jpg(b2, "b2.jpg"), "w": W, "h": b2.height,
               "doorL": doors["left"], "doorR": doors["right"], "monitorTop": int(mon_top) + 2}
    m["b2_open"] = {"src": save_jpg(b2o, "b2_open.jpg"), "w": b2o.width, "h": b2o.height}

    # ---- P1 短视频：每张 3 个竖格，裁成手机屏幕的比例 ----
    vids = []
    screen_aspect = screen["w"] / screen["h"]
    for key in ("p1a", "p1b"):
        for panel in slice_panels(load(key, "RGB"), screen_aspect):
            vids.append(save_jpg(panel, "p1_%d.jpg" % len(vids), 80))
    m["videos"] = vids
    # P2 小游戏画面（周六"打小游戏"用）
    m["games"] = [save_jpg(p, "p2_%d.jpg" % i, 80) for i, p in enumerate(slice_panels(load("p2", "RGB"), screen_aspect))]

    # ---- B3 看旁边：B3-1 是底图，斜眼、看着你两张只截同事变了的那一块来贴 ----
    b3, _ = crop_view(load("b3", "RGB"))
    m["b3"] = {"src": save_jpg(b3, "b3.jpg"), "w": b3.width, "h": b3.height, "patches": {}}
    for key, state in (("b3_2", "look"), ("b3_3", "stare")):
        var, _ = crop_view(load(key, "RGB").resize(load("b3", "RGB").size))
        ys, xs = np.nonzero(diff_dense(b3, var))
        pad = 10
        x0p, y0p = max(0, int(xs.min()) - pad), max(0, int(ys.min()) - pad)
        x1p, y1p = min(b3.width, int(xs.max()) + pad + 1), min(b3.height, int(ys.max()) + pad + 1)
        m["b3"]["patches"][state] = {"src": save_jpg(var.crop((x0p, y0p, x1p, y1p)), "b3_%s.jpg" % state, 85),
                                     "x": x0p, "y": y0p, "w": x1p - x0p, "h": y1p - y0p}
    # 隔板上沿：画面中间那一列，从下往上第一次离开隔板颜色的位置（状态标签放在隔板上）
    col = np.asarray(b3).astype(int)[:, b3.width // 2]
    part = col[-20:].mean(axis=0)
    m["b3"]["partitionTop"] = int(next(y for y in range(b3.height - 20, b3.height // 2, -1)
                                       if np.abs(col[y] - part).sum() > 90))

    # ---- B4 看身后：关门图 + 开门图（只截门）+ 小王的脸（透明，叠在最上面） ----
    b4_full = load("b4", "RGB")
    b4, _ = crop_view(b4_full)
    b4o, _ = crop_view(load("b4_open", "RGB").resize(b4_full.size))
    m["b4"] = {"src": save_jpg(b4, "b4.jpg"), "w": b4.width, "h": b4.height,
               "door": door_rect(diff_dense(b4, b4o), 0, b4.width)}
    m["b4_open"] = {"src": save_jpg(b4o, "b4_open.jpg"), "w": b4o.width, "h": b4o.height}
    face, _ = crop_view(load("b4_face").resize(b4_full.size, Image.LANCZOS))
    m["b4_face"] = {"src": save_png(face, "b4_face.png"), "w": face.width, "h": face.height}

    # ---- 事件画面 ----
    for key in ("e1", "e4", "e5", "e8"):
        im = load(key, "RGB").resize((1024, 1024), Image.LANCZOS)
        m[key] = {"src": save_jpg(im, key + ".jpg"), "w": 1024, "h": 1024}
    e2 = load("e2")
    e2 = e2.crop(alpha_bbox(np.asarray(e2.getchannel("A"))))
    e2.thumbnail((900, 900), Image.LANCZOS)
    m["e2"] = {"src": save_png(e2, "e2.png"), "w": e2.width, "h": e2.height}
    for key in ("e3", "e7"):
        im = load(key, "RGB")
        w, h = im.size
        bh = w // 2
        y0 = (h - bh) // 2
        im = im.crop((0, y0, w, y0 + bh)).resize((1200, 600), Image.LANCZOS)
        m[key] = {"src": save_jpg(im, key + ".jpg"), "w": 1200, "h": 600}
    # 结算页上半屏用的整张 E3（约 4:3 显示，不能用上面裁成 2:1 的那张）
    e3 = load("e3", "RGB").resize((1200, 800), Image.LANCZOS)
    m["e3_full"] = {"src": save_jpg(e3, "e3_full.jpg", 84), "w": 1200, "h": 800}

    # ---- 角色设定图切成单个姿势 ----
    sprites = {}
    for key, name, expected in (("r1", "boss", 5), ("r2", "player", 4), ("r3", "cleaner", 4),
                                ("r4", "juan", 3), ("r5", "hr", 4), ("r6", "it", 2)):
        poses = slice_sheet(load(key), expected)
        if len(poses) != expected:
            print("警告：%s 切出 %d 个姿势，期望 %d 个" % (key, len(poses), expected))
        ref = max(p.height for p in poses)
        sprites[name] = [{"src": save_png(p, "%s_%d.png" % (name, i)), "w": p.width, "h": p.height,
                          "rel": round(p.height / ref, 4)} for i, p in enumerate(poses)]
    m["sprites"] = sprites

    # ---- 包装 ----
    s3 = load("s3", "RGB")
    w, h = s3.size
    cw = round(h * 9 / 16)
    x0s = (w - cw) // 2
    s3 = s3.crop((x0s, 0, x0s + cw, h))
    m["s3"] = {"src": save_jpg(s3, "s3.jpg"), "w": s3.width, "h": s3.height}
    load("s1", "RGB").resize((192, 192), Image.LANCZOS).save(os.path.join(OUT, "icon.png"))
    s2 = load("s2", "RGB")
    m["s2"] = {"src": save_jpg(s2, "s2.jpg"), "w": s2.width, "h": s2.height}

    # 别的脚本手动加进清单的项（desk-shadow、hr-reflection 等）原样保留，不然重跑会丢
    if os.path.exists(MANIFEST):
        with open(MANIFEST, encoding="utf8") as f:
            for k, v in json.load(f).items():
                m.setdefault(k, v)
    # 图片路径相对网页根目录（Vite 会把 public/ 原样拷进产物）
    with open(MANIFEST, "w", encoding="utf8") as f:
        json.dump(m, f, ensure_ascii=False, indent=1)

    total = 0
    for x in sorted(os.listdir(OUT)):
        size = os.path.getsize(os.path.join(OUT, x))
        total += size
        print("%-16s %6.0f KB" % (x, size / 1024))
    print("合计 %.2f MB" % (total / 1024 / 1024))
    print(json.dumps({k: m[k] for k in ("b1", "b1_hand", "b2", "b3", "b4")}, ensure_ascii=False))
    print({k: [(s["w"], s["h"], s["rel"]) for s in v] for k, v in sprites.items()})


if __name__ == "__main__":
    main()
