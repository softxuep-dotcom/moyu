# 手势、图标、加载漫画：art/G1、G2、G3、G8 → public/assets/ui.png、loading.jpg + src/ui-manifest.json
# 用法：python tools/build_ui.py（需要 Pillow、numpy、scipy）
import json, os
import numpy as np
from PIL import Image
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

CELL, HAND = 200, 260
icons = sorted(parts(art('G2_十二图标.png')), key=lambda p: (round((p[0] + p[2].height / 2) / 341 - .5), p[1]))
assert len(icons) == 12
names = ['front', 'side', 'back', 'phone', 'work', 'good', 'angry', 'note', 'docs', 'form', 'yes', 'no']
pic = {n: p[2] for n, p in zip(names, icons)}

# 五个操作按钮（看前方 / 旁边 / 身后、电脑、手机）换成 G8 贴纸图标：上排三个眼睛，下排电脑、手机
g8 = sorted(parts(art('G8_五枚功能图标.png')), key=lambda p: (p[0] + p[2].height / 2 > 512, p[1]))
assert len(g8) == 5
g8k = (CELL - 8) / max(max(p[2].size) for p in g8)   # 五个用同一个缩放，保住原图里的相对大小（三双眼睛一样大）
for n, p in zip(['front', 'side', 'back', 'work', 'phone'], g8): pic[n] = p[2].resize((round(p[2].width * g8k), round(p[2].height * g8k)), Image.LANCZOS)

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
