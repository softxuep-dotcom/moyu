"""Build the small runtime textures used by the desk shop and tea break."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
art = root / 'art'
assets = root / 'public/assets'

def export_sheet(pattern, cols, rows, names):
    im = Image.open(next(art.glob(pattern))).convert('RGBA')
    for i, name in enumerate(names):
        if not name:
            continue
        c, r = i % cols, i // cols
        tile = im.crop((c * im.width // cols, r * im.height // rows,
                        (c+1) * im.width // cols, (r+1) * im.height // rows))
        box = tile.getchannel('A').point(lambda a: 255 if a > 60 else 0).getbbox()
        tile = tile.crop(box)
        tile.thumbnail((144,144), Image.Resampling.LANCZOS)
        sprite = Image.new('RGBA',(148,148))
        sprite.alpha_composite(tile,((148-tile.width)//2,(148-tile.height)//2))
        sprite.quantize(128,method=Image.Quantize.FASTOCTREE).save(assets/f'decor-{name}.png',optimize=True)

export_sheet('G4_*',4,4,'plant shiba lucky lucky-2 cup cat cat-2 jar calendar cube fan fan-2 reeds'.split())
export_sheet('G5_*',3,3,'paw ears cloud'.split())
export_sheet('G6_*',4,1,['cake'])
export_sheet('风扇两帧和茶歇门牌.png',3,1,['fan','fan-2','tea-sign'])
im = Image.open(next(art.glob('P1-3_*'))).convert('RGB')
for i in range(3):
    frame = im.crop((i*im.width//3+7,0,(i+1)*im.width//3-7,im.height))
    frame.thumbnail((320,640),Image.Resampling.LANCZOS)
    frame.save(assets/f'pet-{i}.jpg', quality=77,optimize=True)
chair = Image.open(art/'空置的办公室转椅.png').convert('RGB')
chair.thumbnail((600,700),Image.Resampling.LANCZOS)
chair.save(assets/'tea-chair.jpg',quality=75,optimize=True)
# Isolate the dark plastic from the actual painted phone. The warmer thumb
# outline and the skin stay transparent, including along the grip.
from PIL import ImageFilter
frame_box = (294, 457, 799, 1246)
hand = Image.open(assets/'b1_hand.png').convert('RGBA').crop(frame_box)
mask = Image.new('L',hand.size)
mask.putdata([a if max(abs(r-53),abs(g-46),abs(b-47)) <= 5 else 0 for r,g,b,a in hand.getdata()])
mask = mask.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(0.8))
for name,color in [('pink','#E99CA7'),('mint','#94CCB6'),('cream','#F1D491'),('blue','#94BDD4')]:
    im = Image.new('RGBA',hand.size,color)
    im.putalpha(mask)
    im.resize((253,395),Image.Resampling.LANCZOS).quantize(64,method=Image.Quantize.FASTOCTREE).save(assets/f'case-{name}.png',optimize=True)
