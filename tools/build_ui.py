# 手势、图标、加载漫画：art/G1、G2、G3 → public/assets/ui.png、loading.jpg + src/ui-manifest.json
# 用法：python tools/build_ui.py（需要 Pillow、numpy、scipy）
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
art = lambda n: Image.open(os.path.join(R, 'art', n)).convert('RGBA')

def parts(im):                     # 按透明缝切开，丢掉很淡的底噪；从上到下、从左到右排
    a = np.array(im); a[..., 3][a[..., 3] < 40] = 0
    im = Image.fromarray(a)
    lab, n = nd.label(nd.binary_dilation(a[..., 3] > 0, iterations=6))
    out = []
    for i, s in enumerate(nd.find_objects(lab)):
        if (lab[s] == i + 1).sum() < 5000: continue
        b = a[s].copy(); b[lab[s] != i + 1] = 0
        p = Image.fromarray(b); out.append((s[0].start, s[1].start, p.crop(p.getbbox())))
    return out

CELL, HAND = 168, 260
icons = sorted(parts(art('G2_十二图标.png')), key=lambda p: (round((p[0] + p[2].height / 2) / 341 - .5), p[1]))
assert len(icons) == 12
names = ['front', 'side', 'back', 'phone', 'work', 'good', 'angry', 'note', 'docs', 'form', 'yes', 'no']
pic = {n: p[2] for n, p in zip(names, icons)}

# 看前方 / 旁边 / 身后：原图画成了独眼人头，改成程序画的眼睛 + 原图里的箭头
def arrow(n):
    im = pic[n]; a = np.array(im).astype(int)
    yellow = (a[..., 0] > 200) & (a[..., 1] > 130) & (a[..., 2] < 130) & (a[..., 3] > 200)
    lab, k = nd.label(nd.binary_dilation(yellow, iterations=2)); best = 1 + int(np.argmax(nd.sum(yellow, lab, range(1, k + 1))))
    core = nd.binary_fill_holes(lab == best)
    mask = nd.binary_dilation(core, iterations=9)          # 带上深色描边
    dark = a[..., :3].sum(2) < 330
    keep = core | (mask & dark)
    b = np.array(im); b[~keep] = 0
    p = Image.fromarray(b); return p.crop(p.getbbox())
def eye():
    S = 4; w, h = 220 * S, 150 * S; im = Image.new('RGBA', (w, h)); d = ImageDraw.Draw(im)
    def almond(k):
        t = np.linspace(0, np.pi, 80); x = np.concatenate([np.cos(t), -np.cos(t)]); y = np.concatenate([-np.sin(t) ** 1.15, np.sin(t) ** 1.15])
        return [(w / 2 + X * (88 * S + k), h / 2 + Y * (50 * S + k)) for X, Y in zip(x, y)]
    d.polygon(almond(18 * S), fill='#FFFFFF'); d.polygon(almond(9 * S), fill='#37363B'); d.polygon(almond(0), fill='#FFFFFF')
    c = lambda r, f, dx=0, dy=0: d.ellipse([w / 2 + dx - r, h / 2 + dy - r, w / 2 + dx + r, h / 2 + dy + r], fill=f)
    c(42 * S, '#37363B'); c(33 * S, '#7BA6B8'); c(19 * S, '#37363B'); c(10 * S, '#FFFFFF', 12 * S, -13 * S)
    im = im.resize((220, 150), Image.LANCZOS); return im.crop(im.getbbox())
def outline(im, n=7):
    pad = Image.new('RGBA', (im.width + 2 * n, im.height + 2 * n)); pad.paste(im, (n, n), im)
    a = np.array(pad); m = nd.gaussian_filter(nd.binary_dilation(a[..., 3] > 90, iterations=n).astype(float), 1)
    w = np.full_like(a, 255); w[..., 3] = (np.clip(m, 0, 1) * 255).astype('uint8')
    out = Image.fromarray(w); out.alpha_composite(pad); return out
def combo(n, where):
    e, ar = eye(), arrow(n); gap = 6
    ar = ar.resize((round(ar.width * 1.15), round(ar.height * 1.15)), Image.LANCZOS)
    if where == 'up': W, H = max(e.width, ar.width), e.height + ar.height + gap; pe, pa = ((W - e.width) // 2, ar.height + gap), ((W - ar.width) // 2, 0)
    elif where == 'right': W, H = e.width + ar.width + gap, max(e.height, ar.height); pe, pa = (0, (H - e.height) // 2), (e.width + gap, (H - ar.height) // 2)
    else: W, H = max(e.width, ar.width), e.height + ar.height + gap; pe, pa = ((W - e.width) // 2, 0), ((W - ar.width) // 2, e.height + gap)
    im = Image.new('RGBA', (W, H)); im.paste(e, pe, e); im.alpha_composite(outline(ar, 5) if False else ar, pa); return outline(im)
for n, w in (('front', 'up'), ('side', 'right'), ('back', 'down')): pic[n] = combo(n, w)

atlas = Image.new('RGBA', (CELL * 6, CELL * 2 + HAND)); man = {}
for i, n in enumerate(names):
    im = pic[n].copy(); im.thumbnail((CELL - 8, CELL - 8), Image.LANCZOS)
    x, y = (i % 6) * CELL + (CELL - im.width) // 2, (i // 6) * CELL + (CELL - im.height) // 2
    atlas.paste(im, (x, y)); man[n] = [x, y, im.width, im.height]
# 两只手同一个比例、按袖口右下角对齐；tip 是按下时指尖在格子里的位置
hands = sorted(parts(art('G1_手势两姿态.png')), key=lambda p: p[1])
k = (HAND - 12) / max(max(h[2].size) for h in hands); px = []
for i, (_, _, h) in enumerate(hands):
    im = h.resize((round(h.width * k), round(h.height * k)), Image.LANCZOS); px.append(im)
    ox = i * (HAND + 10)
    atlas.paste(im, (ox + HAND - 6 - im.width, CELL * 2 + HAND - 6 - im.height))
man['hand0'] = [0, CELL * 2, HAND, HAND]; man['hand1'] = [HAND + 10, CELL * 2, HAND, HAND]
a = np.array(px[1])[..., 3] > 128; col = np.where(a[:, :14].any(1))[0]; low = np.where(a[:, 4:40].any(1))[0].max()
man['tip'] = [HAND - 6 - px[1].width + 22, HAND - 6 - px[1].height + int(low) - 8]
src = 'assets/ui.png'
atlas.save(os.path.join(R, 'public', src), optimize=True)
com = art('G3_加载三格漫画.png').convert('RGB').resize((800, 1200), Image.LANCZOS); com.save(os.path.join(R, 'public/assets/loading.jpg'), quality=76, optimize=True, progressive=True)
json.dump({'src': src, 'w': atlas.width, 'h': atlas.height, **man}, open(os.path.join(R, 'src/ui-manifest.json'), 'w'), indent=1)
print(man)
