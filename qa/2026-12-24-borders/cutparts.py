# Cut the ChatGPT sheets in src/ (painted on flat magenta) into the parts that app/frames.js animates.
# usage: python cutparts.py   (needs Pillow)
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "../2026-12-17-frames/mlbb"))
sys.argv = sys.argv[:1]  # cut.py reads its own arguments on import
from cut import key
from PIL import Image, ImageChops
OUT = os.path.join(HERE, "../../app/assets/frames/parts")
WIDTH = {'jeep': 150, 'block': 70, 'star': 60, 'puff': 60, 'head': 170, 'shut': 170, 'ink': 180, 'arm': 580, 'stub': 160, 'pencil': 66, 'penguin': 100, 'sneeze': 138, 'ice': 60, 'ices': 80, 'cloud': 100, 'gecko': 90, 'dizzy': 90, 'flag': 140, 'wheel': 340, 'bird': 82, 'hop': 105, 'nap': 85, 'zap': 125, 'bolt': 56, 'burst': 160, 'dragon': 135, 'gulp': 135, 'tail': 130, 'flame': 84, 'body': 820, 'asleep': 118, 'awake': 120, 'hammer': 46, 'clock': 300, 'hour': 38, 'point': 165, 'tassel': 48, 'hundred': 170, 'line': 940}


def save(im, name):
    im.resize((WIDTH[name], round(im.height * WIDTH[name] / im.width)), Image.LANCZOS).save(f"{OUT}/{name}.webp", quality=88, method=6)


Q = {"tl": (0, 0, 498, 498), "tr": (502, 0, 998, 498), "bl": (0, 502, 498, 996), "br": (502, 502, 998, 996), "all": (0, 0, 998, 996)}
PARTS = {"jeep": ("jeep", "all"), "block": ("road", "tl"), "star": ("road", "tr"), "puff": ("road", "bl"),
         "head": ("octo", "tl"), "shut": ("octo", "tr"), "ink": ("octo", "br"), "pencil": ("pencil", "tl"), "stroke": ("pencil", "bl"), "arm": ("arm", "all"), "stub": ("octo", "bl"),
         "penguin": ("frost", "tl"), "sneeze": ("frost", "tr"), "ice": ("frost", "bl"), "ices": ("frost", "br"),
         "gecko": ("gecko", "tl"), "flag": ("gecko", "tr"), "dizzy": ("gecko", "bl"), "wheel": ("wheel", "all"), "cloud": ("cloud", "tr"),
         "bird": ("maya", "tl"), "hop": ("maya", "tr"), "nap": ("maya", "bl"), "zap": ("maya", "br"),
         "bolt": ("spark", "bl"), "burst": ("spark", "br"),
         "dragon": ("dragon", "tl"), "gulp": ("dragon", "tr"), "tail": ("dragon", "bl"), "flame": ("dragon", "br"), "body": ("body", "all"),
         "asleep": ("time", "tl"), "awake": ("time", "tr"), "hammer": ("time", "bl"), "clock": ("clock", "all"), "hour": ("hands", "tr"),
         "point": ("parol", "tl"), "tassel": ("parol", "tr"), "hundred": ("parol", "bl")}
for name, (src, q) in PARTS.items():
    f = f"{HERE}/src/{src}.webp"
    a = key(Image.open(f).crop(Q[q]))
    if name != "wheel": a = a.crop(a.getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox())
    if name not in ("jeep", "ink", "block", "penguin", "sneeze", "ice", "ices", "cloud", "point"):  # none of these has any pink or violet, so blue above green is left-over background
        r, g, b, al = a.split()
        if name == "arm": g = g.point(lambda v: round(v * .93))  # closer to the head's coral
        a = Image.merge("RGBA", (r, g, ImageChops.darker(b, g), al))
    if name == "ink": a = Image.merge("RGBA", (*[c.point(lambda v, k=k: min(255, v + k)) for c, k in zip(a.split(), (22, 78, 105))], a.getchannel("A")))  # readable on navy
    if name == "stroke": stroke = a
    else: save(a, name)
# The drawn line must go all the way round: keep the caps, repeat the middle, mirrored so the joins do not show.
s = stroke; h = s.height; cap = h // 2 + 4; mid = s.crop((cap, 0, s.width - cap, h)); L = round(h * 23)
line = Image.new("RGBA", (L, h)); x = cap; i = 0
while x < L - cap:
    line.paste(mid if i % 2 == 0 else mid.transpose(Image.FLIP_LEFT_RIGHT), (x, 0)); x += mid.width; i += 1
line.paste(s.crop((0, 0, cap, h)), (0, 0)); line.paste(s.crop((s.width - cap, 0, s.width, h)), (L - cap, 0)); save(line, "line")
