# HR 映在手机屏幕上的人影：art/HR反光_原图.png → public/assets/hr-reflection.png
# 人影压暗 + 一圈白边 + 最外面一圈细黑边：亮的视频上看暗影，暗的视频上看白边（1.1，原来 6 段视频里 5 段认不出）
# 用法：python tools/build_reflection.py ，跑完要改 src/assets-manifest.json 里的 w、h
from PIL import Image, ImageFilter, ImageChops
SRC, OUT, W = 'art/HR反光_原图.png', 'public/assets/hr-reflection.png', 360
im = Image.open(SRC).convert('RGBA')
im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())
pad = 24
k = (W - pad * 2) / im.width
im = im.resize((W - pad * 2, round(im.height * k)), Image.LANCZOS)
canvas = Image.new('RGBA', (W, im.height + pad * 2), (0, 0, 0, 0))
canvas.paste(im, (pad, pad), im)
a = canvas.getchannel('A')
mask = a.point(lambda v: 255 if v > 60 else 0)
rim = mask.filter(ImageFilter.MaxFilter(11))           # 白边宽约 5 像素
outer = rim.filter(ImageFilter.MaxFilter(5))           # 再外面一圈细黑边
out = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
out.paste(Image.new('RGBA', canvas.size, (30, 22, 40, 200)), (0, 0), outer)
out.paste(Image.new('RGBA', canvas.size, (255, 255, 255, 255)), (0, 0), rim)
r, g, b, _ = canvas.split()
dark = Image.merge('RGBA', [c.point(lambda v: int(v * 0.55)) for c in (r, g, b)] + [mask])
out.paste(dark, (0, 0), mask)
out.save(OUT)
print(OUT, out.size)
