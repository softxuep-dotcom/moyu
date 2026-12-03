# -*- coding: utf-8 -*-
"""生成全部音效，输出到 public/sfx/*.mp3，并生成试听页 store/音效试听.html。

素材：
- tools/sfx_src/*.ogg 来自 Kenney（www.kenney.nl）的 Interface Sounds / RPG Audio / Impact Sounds，
  授权 CC0，可商用、不用署名，授权文件在同一个文件夹。
- 其余（点按钮、被叫走、继续一次，以及几个备选）由本脚本合成。

用法：在项目根目录运行  python tools/make_sfx.py   （需要 numpy 和 ffmpeg）
换声音：改 PICK 里对应的字母，再跑一遍。
"""
import base64
import json
import os
import subprocess
import tempfile
import wave

import numpy as np

SR = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "sfx_src")
OUT = os.path.join(ROOT, "public", "sfx")
PAGE = os.path.join(ROOT, "store", "音效试听.html")
rng = np.random.default_rng(20261203)

STEP = {"C": -9, "D": -7, "E": -5, "F": -4, "G": -2, "A": 0, "B": 2}


def hz(name):
    return 440.0 * 2 ** ((STEP[name[0]] + 12 * (int(name[-1]) - 4)) / 12)


# ---------- 录音素材 ----------
_cache = {}


def ogg(name, rate=1.0, vol=1.0):
    """读一个素材：去掉开头空白，峰值归一，rate 变调（同时变快慢）"""
    if name not in _cache:
        raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", os.path.join(SRC, name + ".ogg"), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).astype(float)
        x = x / np.abs(x).max()
        on = np.nonzero(np.abs(x) > 0.03)[0]
        _cache[name] = release(x[max(0, on[0] - 60):min(len(x), on[-1] + 1200)], 0.02)
    x = _cache[name]
    if rate != 1.0:
        x = np.interp(np.arange(0, len(x) - 1, rate), np.arange(len(x)), x)
    return x * vol


def steps(names, gap, vols, rate=1.0):
    """脚步：越走越近，所以一步比一步响"""
    return mix([(i * gap, ogg(n, rate * (1 + 0.02 * (i % 2))), v) for i, (n, v) in enumerate(zip(names, vols))])


# ---------- 合成 ----------
def t(dur):
    return np.arange(int(SR * dur)) / SR


def attack(x, sec=0.003):
    n = max(1, int(SR * sec)); x = x.copy(); x[:n] *= np.linspace(0, 1, n); return x


def release(x, sec=0.02):
    n = min(len(x), max(1, int(SR * sec))); x = x.copy(); x[-n:] *= np.linspace(1, 0, n); return x


def marimba(f, dur=0.5, bright=1.0):
    k = t(dur)
    x = np.sin(2 * np.pi * f * k) * np.exp(-k * 7.5)
    x += 0.28 * bright * np.sin(2 * np.pi * f * 4 * k) * np.exp(-k * 22)
    x += 0.07 * bright * np.sin(2 * np.pi * f * 9.2 * k) * np.exp(-k * 45)
    return release(attack(x, 0.002))


def bell(f, dur=0.8):
    k = t(dur)
    x = np.sin(2 * np.pi * f * k) * np.exp(-k * 5)
    x += 0.35 * np.sin(2 * np.pi * f * 2.756 * k) * np.exp(-k * 11)
    x += 0.12 * np.sin(2 * np.pi * f * 5.4 * k) * np.exp(-k * 24)
    return release(attack(x, 0.002))


def sweep(f0, f1, dur, decay=6.0, curve=1.0):
    k = t(dur)
    f = f0 + (f1 - f0) * (k / dur) ** curve
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-k * decay)
    return release(attack(x, 0.004), min(0.03, dur / 3))


def mix(parts):
    end = max(int(SR * s) + len(x) for s, x, _ in parts)
    out = np.zeros(end)
    for s, x, v in parts:
        i = int(SR * s); out[i:i + len(x)] += x * v
    return out


def notes(inst, seq, gap, vol=1.0, **kw):
    return [(i * gap, inst(hz(n), **kw), vol) for i, n in enumerate(seq)]


def plucks(seq, gap, vol=1.0):
    """用拨弦素材弹旋律（原音是 E6）"""
    return [(i * gap, ogg("pluck_001", hz(n) / 1320.0), vol) for i, n in enumerate(seq)]


def room(x, amount=0.16):
    out = np.concatenate([x, np.zeros(int(SR * 0.12))])
    for d, g in ((0.023, 0.6), (0.041, 0.42), (0.067, 0.28), (0.089, 0.18)):
        i = int(SR * d); out[i:i + len(x)] += x * g * amount
    return out


def wah(f0, f1, dur):
    k = t(dur)
    f = f0 + (f1 - f0) * (k / dur) + 5 * np.sin(2 * np.pi * 6.5 * k) * (k / dur)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.16 * np.sin(3 * ph)
    return release(attack(x * np.exp(-k * 2.2), 0.02), 0.06)


BOSS = ["footstep00", "footstep01", "footstep02", "footstep03"]
WOOD = ["footstep_wood_000", "footstep_wood_001", "footstep_wood_002", "footstep_wood_000"]
CONC = ["footstep_concrete_000", "footstep_concrete_001", "footstep_concrete_002", "footstep_concrete_000"]
LIGHT = ["impactWood_light_000", "impactWood_light_001", "impactWood_light_002", "impactWood_light_000"]
NEARER = (0.35, 0.55, 0.78, 1.0)

# 名字: (中文, 峰值, {字母: (说明, 函数)})。用户已认可的只有一个选项
SOUNDS = {
    "tap": ("点按钮 / 切回工作 / 继续休息 / 看一眼", 0.42, {"A": ("泡泡（已认可）", lambda: sweep(420, 880, 0.09, 22))}),
    "caught": ("被叫走", 0.6, {"A": ("哇哇哇（已认可）", lambda: mix([(0, wah(392, 360, 0.24), 0.8), (0.28, wah(349, 318, 0.24), 0.8), (0.56, wah(311, 220, 0.62), 0.95)]))}),
    "revive": ("继续一次", 0.55, {"A": ("木琴上行（已认可）", lambda: room(mix(notes(marimba, ["C5", "D5", "E5", "G5", "A5"], 0.055, dur=0.35))))}),
    "swipe": ("刷视频", 0.3, {
        "A": ("水滴", lambda: ogg("drop_002")),
        "B": ("轻快上滑", lambda: ogg("maximize_009")),
        "C": ("布料轻拂", lambda: ogg("cloth4", 1.5)),
        "D": ("高一点的泡泡", lambda: sweep(620, 1180, 0.07, 26)),
        "E": ("小水滴", lambda: ogg("drop_001")),
    }),
    "page": ("翻书", 0.45, {
        "A": ("真实翻页 · 短", lambda: ogg("bookFlip3")),
        "B": ("真实翻页 · 中", lambda: ogg("bookFlip2")),
        "C": ("真实翻页 · 脆", lambda: ogg("bookFlip1")),
    }),
    "blip": ("打小游戏", 0.28, {
        "A": ("拨弦", lambda: ogg("pluck_002", 0.6)),
        "B": ("水滴", lambda: ogg("drop_001", 0.8)),
        "C": ("按键", lambda: ogg("toggle_002")),
    }),
    "near": ("老板走到桌前（你在工作时）", 0.6, {
        "A": ("皮鞋脚步走近", lambda: steps(BOSS, 0.3, NEARER)),
        "B": ("木地板脚步走近", lambda: steps(WOOD, 0.3, NEARER, 1.5)),
        "C": ("硬地面脚步走近", lambda: steps(CONC, 0.28, NEARER, 1.1)),
        "D": ("只有两步", lambda: steps(BOSS[1:3], 0.28, (0.7, 1.0))),
    }),
    "heels": ("HR 走到身后（你在工作时，高跟鞋）", 0.5, {
        "A": ("高跟鞋 · 脆", lambda: steps(CONC, 0.22, NEARER, 2.3)),
        "B": ("高跟鞋 · 木头", lambda: steps(LIGHT, 0.22, NEARER, 2.4)),
        "C": ("高跟鞋 · 玻璃质感", lambda: mix([(i * 0.22, ogg("glass_001", 0.75) * 0.35, v) for i, v in enumerate(NEARER)] + [(i * 0.22, ogg(CONC[i], 2.2), v) for i, v in enumerate(NEARER)])),
        "D": ("和老板一样的脚步，快一点", lambda: steps(BOSS, 0.2, NEARER, 1.35)),
    }),
    "phew": ("好险！", 0.5, {
        "A": ("上扬提示", lambda: ogg("confirmation_001")),
        "B": ("清脆两声", lambda: ogg("confirmation_003", 0.6)),
        "C": ("原来的钟琴", lambda: room(mix(notes(bell, ["E5", "G5", "C6"], 0.07, dur=0.5)))),
    }),
    "praise": ("被阿姨夸", 0.45, {
        "A": ("俏皮上扬", lambda: ogg("question_003", 0.6)),
        "B": ("俏皮下滑", lambda: ogg("question_001", 0.8)),
        "C": ("低一点", lambda: ogg("question_002")),
    }),
    "star": ("攒够星星", 0.5, {
        "A": ("亮晶晶", lambda: ogg("confirmation_002", 0.6)),
        "B": ("上扬提示", lambda: ogg("confirmation_004", 0.8)),
        "C": ("拨弦上行", lambda: mix(plucks(["C5", "E5", "G5", "C6"], 0.075))),
        "D": ("原来的钟琴", lambda: room(mix(notes(bell, ["C5", "E5", "G5", "C6"], 0.075, dur=0.8)))),
    }),
    "dark": ("停电", 0.55, {
        "A": ("开关 + 下滑", lambda: mix([(0, ogg("switch_002"), 0.8), (0.08, ogg("minimize_006", 0.9), 0.9)])),
        "B": ("只有开关", lambda: ogg("switch_002")),
        "C": ("只有下滑", lambda: ogg("minimize_006", 0.8)),
    }),
    "light": ("来电", 0.5, {
        "A": ("开关 + 上滑", lambda: mix([(0, ogg("switch_001"), 0.6), (0.08, ogg("maximize_006", 1.1), 0.9)])),
        "B": ("只有开关", lambda: ogg("switch_001")),
        "C": ("只有上滑", lambda: ogg("maximize_006")),
    }),
    "win": ("过关", 0.6, {
        "A": ("拨弦旋律 + 亮晶晶", lambda: room(mix(plucks(["C5", "E5", "G5", "C6", "G5", "C6"], 0.11) + [(0.68, ogg("confirmation_002", 0.6), 0.6)]), 0.12)),
        "B": ("上扬提示两次", lambda: mix([(0, ogg("confirmation_001"), 0.8), (0.28, ogg("confirmation_001", 1.26), 1.0)])),
        "C": ("原来的木琴小段", lambda: room(mix(notes(marimba, ["C5", "E5", "G5", "C6"], 0.11, 0.9, dur=0.5) + [(0.5 + s, x, v) for s, x, v in notes(marimba, ["A5", "C6"], 0.13, 0.9, dur=0.5)] + [(0.8, bell(hz(n), 1.1), 0.5) for n in ("C5", "E5", "G5", "C6")]))),
    }),
    "lazy": ("没攒够", 0.45, {
        "A": ("温和下行", lambda: mix([(0, ogg("question_002"), 0.9), (0.26, ogg("question_002", 0.8), 0.8)])),
        "B": ("轻轻下滑", lambda: ogg("minimize_008", 0.8)),
        "C": ("拨弦下行", lambda: mix(plucks(["G5", "E5", "D5"], 0.16))),
    }),
    "count": ("倒计时", 0.4, {
        "A": ("滴答", lambda: ogg("tick_001")),
        "B": ("拨弦", lambda: ogg("pluck_002", 0.5)),
    }),
}
# 现在游戏里用哪一个（2026-12-03 用户试听后定的）。“不要”= 游戏里没有这个声音
PICK = {"tap": "A", "caught": "A", "revive": "A", "near": "A", "heels": "A", "star": "D", "win": "C", "lazy": "C", "count": "A",
        "swipe": "不要", "page": "不要", "blip": "不要", "phew": "不要", "praise": "不要", "dark": "不要", "light": "不要"}


def encode(x, peak, path):
    x = x / np.abs(x).max() * peak
    with tempfile.TemporaryDirectory() as d:
        wav = os.path.join(d, "a.wav")
        with wave.open(wav, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
            w.writeframes((x * 32767).astype("<i2").tobytes())
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-ac", "1", "-b:a", "64k", "-map_metadata", "-1", path], check=True)


def main():
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".mp3") and PICK.get(f[:-4], "不要") == "不要":
            os.remove(os.path.join(OUT, f))
    rows, total = [], 0
    with tempfile.TemporaryDirectory() as d:
        for name, (label, peak, opts) in SOUNDS.items():
            row = {"name": name, "label": label, "pick": PICK[name], "opts": []}
            for k, (desc, make) in opts.items():
                x = make(); p = os.path.join(d, name + k + ".mp3")
                encode(x, peak, p)
                with open(p, "rb") as fh:
                    data = fh.read()
                row["opts"].append({"k": k, "desc": desc, "src": "data:audio/mpeg;base64," + base64.b64encode(data).decode()})
                if k == PICK[name]:
                    with open(os.path.join(OUT, name + ".mp3"), "wb") as fh:
                        fh.write(data)
                    total += len(data)
                    print("%-7s %s %-14s %.2f 秒 %5.1f KB" % (name, k, desc, len(x) / SR, len(data) / 1024))
            rows.append(row)
    print("合计 %d 个 %.0f KB" % (sum(v != "不要" for v in PICK.values()), total / 1024))
    with open(os.path.join(ROOT, "tools", "sfx_page.html"), encoding="utf-8") as fh:
        html = fh.read()
    with open(PAGE, "w", encoding="utf-8", newline="") as fh:
        fh.write(html.replace("/*DATA*/[]", json.dumps(rows, ensure_ascii=False)))
    print("试听页", PAGE, "%.0f KB" % (os.path.getsize(PAGE) / 1024))


if __name__ == "__main__":
    main()
