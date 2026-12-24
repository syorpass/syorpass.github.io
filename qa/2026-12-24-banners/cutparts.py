# Cut the ChatGPT pictures in src/ into the parts that app/frames.js animates: backgrounds to 720 x 277, sheets on flat magenta to cut-outs.
# usage: python cutparts.py   (needs Pillow)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../2026-12-17-frames/mlbb"))
sys.argv = sys.argv[:1]  # cut.py reads its own arguments on import
from cut import key
from PIL import Image, ImageChops, ImageDraw, ImageFilter
OUT = os.path.join(HERE, "../../app/assets/frames/parts")
Q = {"tl": (0, 0, 498, 498), "tr": (502, 0, 998, 498), "bl": (0, 502, 498, 996), "br": (502, 502, 998, 996), "br+": (470, 502, 998, 996), "all": (0, 0, 998, 996)}
SHEETS = {  # name: (sheet, quarter, width); below 1 it is a scale, and 0 keeps the scale of the other poses on its sheet
    "mug": ("kopi", "tl", 150), "ouch": ("kopi", "tr", 150), "splash": ("kopi", "bl", 170),
    "brave": ("pandesal2", "tl", 0), "fly": ("pandesal2", "tr", 110), "tuck": ("pandesal2", "bl", 0), "bliss": ("pandesal2", "br+", 0),
    "bag": ("notes", "tl", 150), "bagyay": ("notes", "tr", 0), "sheet": ("notes", "br", 120),
    "runa": ("student", "tl", .48), "runb": ("student", "tr", 0), "dive": ("student", "bl", 0), "flat": ("student", "br", 0),
    "goat": ("goat", "tl", .48), "gape": ("goat", "tr", 0), "chew": ("goat", "bl", 0), "gallop": ("goat", "br", 0),
    "fleea": ("chase", "tl", .48), "fleeb": ("chase", "tr", 0), "gather": ("chase", "bl", 0), "chewb": ("chase", "br", 0),
    "trike": ("trike", "all", 240), "kid": ("riders", "tl", 90), "sack": ("riders", "tr", 80), "hen": ("riders", "bl", 80), "henrun": ("riders", "br", 95),
}
# Backgrounds: the strips to keep, top to bottom, as (from, to) in the 1000 x 666 picture. A quiet piece of wall is left out so that it fits 540 x 208.
# Then pieces that move, as (from box, to box, round?), with soft edges.
SCENES = {
    "kopi": ("kopi-bg", [(112, 440), (471, 528)], []),
    "field": ("field-bg", [(106, 491)], []),
    # clear sky over the cut clouds; app/frames.js moves the real one
    "hill": ("hill-bg", [(156, 541)], [((420, 156, 640, 206), (760, 0, 980, 50), False)]),
}

sky = Image.open(f"{HERE}/src/hill-bg.webp").convert("RGB").crop((60, 70, 268, 162))  # the left cloud, cut by its light colour
cloud = sky.copy(); cloud.putalpha(sky.getchannel("R").point(lambda v: max(0, min(255, (v - 70) * 5)))); cloud.resize((120, 53), Image.LANCZOS).save(f"{OUT}/cloud2.webp", quality=88, method=6)
LIFT = {"hill": 1.12, "field": 1.12}  # evenings that are a little darker

scales = {}
for name, (src, q, width) in sorted(SHEETS.items(), key=lambda item: not item[1][2]):
    if not os.path.exists(f"{HERE}/src/{src}.webp"): continue
    a = key(Image.open(f"{HERE}/src/{src}.webp").crop(Q[q])); a = a.crop(a.getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox())
    r, g, b, al = a.split(); a = Image.merge("RGBA", (r, g, ImageChops.darker(b, g), al.filter(ImageFilter.MinFilter(5))))  # nothing here is pink or violet: blue above green is left-over background, and so are the outermost two pixels
    scales.setdefault(src, width if width < 1 else width / a.width); width = width if width >= 1 else round(a.width * scales[src])
    a.resize((width, round(a.height * width / a.width)), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=88, method=6)
for name, (src, strips, moves) in SCENES.items():
    if not os.path.exists(f"{HERE}/src/{src}.webp"): continue
    im = Image.open(f"{HERE}/src/{src}.webp").convert("RGB"); tall = sum(b - a for a, b in strips); out = Image.new("RGB", (1000, tall)); y = 0
    for a, b in strips: out.paste(im.crop((0, a, 1000, b)), (0, y)); y += b - a
    for box, to, disc in moves:
        w, h = to[2] - to[0], to[3] - to[1]; soft = Image.new("L", (w, h), 0); d = ImageDraw.Draw(soft)
        if disc: d.ellipse((6, 6, w - 7, h - 7), fill=255)
        else: d.rectangle((0 if to[0] == 0 else 10, 0 if to[1] == 0 else 10, w if to[2] == 1000 else w - 11, h - (11 if to[1] == 0 else 0)), fill=255)
        out.paste(im.crop(box).resize((w, h), Image.LANCZOS), to[:2], soft.filter(ImageFilter.GaussianBlur(3 if disc else 5)))
    if name in LIFT: out = out.point([round(255 * (v / 255) ** LIFT[name]) for v in range(256)] * 3)
    print(name, "height", tall, "of 385"); out.resize((720, 277), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=82, method=6)
