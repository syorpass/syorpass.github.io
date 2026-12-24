# Cut the ChatGPT sheets in src/ into app/assets/race/ for app/race.js.
# usage: python cutparts.py   (needs Pillow; s1-s4, s9 and t1-t5: racers, s5 street, s6 flags, s7 far background, s8 podium)
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(HERE, "../../app/assets/race")
sys.path.insert(0, os.path.join(HERE, "../2026-12-17-frames/mlbb")); sys.argv = sys.argv[:1]  # cut.py reads its own arguments on import
from cut import key
from PIL import Image, ImageChops, ImageFilter
Q = {"tl": (0, 0, 498, 498), "tr": (502, 0, 998, 498), "bl": (0, 502, 498, 996), "br": (502, 502, 998, 996), "wide": (0, 0, 998, 662)}
CUTS = {"chick-run": ("s1", "tl"), "cat-run": ("s1", "tr"), "fox-run": ("s1", "bl"), "owl-run": ("s1", "br"), "chick-trip": ("s2", "tl"), "cat-trip": ("s2", "tr"), "fox-trip": ("s2", "bl"), "owl-trip": ("s2", "br"),
        "carabao-run": ("s3", "tl"), "hamster-run": ("s3", "tr"), "carabao-trip": ("s3", "bl"), "hamster-trip": ("s3", "br"), "chick-win": ("s4", "tl"), "cat-win": ("s4", "tr"), "fox-win": ("s4", "bl"), "owl-win": ("s4", "br"),
        "house-a": ("s5", "tl"), "house-b": ("s5", "tr"), "palm": ("s5", "bl"), "lamp": ("s5", "br"), "flags": ("s6", "wide"), "podium": ("s8", "wide"), "carabao-win": ("s9", "tl"), "hamster-win": ("s9", "tr"),
        "phoenix-run": ("t4", "tl"), "eagle-run": ("t4", "tr"), "phoenix-trip": ("t4", "bl"), "eagle-trip": ("t4", "br"), "phoenix-win": ("t5", "tl"), "eagle-win": ("t5", "tr")}
for sheet, pose in (("t1", "run"), ("t2", "trip"), ("t3", "win")):
    for name, q in (("sloth", "tl"), ("tarsier", "tr"), ("octopus", "bl"), ("pufferfish", "br")): CUTS[f"{name}-{pose}"] = (sheet, q)

def cutout(src, q):
    a = Image.open(f"{HERE}/src/{src}.webp").convert("RGB").crop(Q[q]); r, g, b = a.split(); a = key(a)
    a.putalpha(ImageChops.darker(a.getchannel("A"), ImageChops.subtract(ImageChops.darker(r, b), g).point(lambda v: 255 - max(0, min(255, (v - 40) * 8)))))  # shaded background between arms
    a = a.crop(a.getchannel("A").point(lambda v: 255 if v > 60 else 0).getbbox()); a = a.crop((0, 0, a.width, a.height - (0 if q == "wide" else 4)))  # the lowest edge caught a red shine
    r, g, b, al = a.split(); clean = ImageChops.darker(b, g)
    # the rim takes its colour from just inside, so no background is left in fur; real blue inside stays blue
    solid = al.point(lambda v: 255 if v == 255 else 0).filter(ImageFilter.MinFilter(7)); inner = a.copy(); inner.putalpha(solid)
    near = inner.convert("RGBa").filter(ImageFilter.GaussianBlur(4)).convert("RGBA"); known = near.getchannel("A").point(lambda v: 255 if v > 12 else 0)
    rim = Image.composite(near.convert("RGB"), Image.merge("RGB", (r, g, clean)), known); r, g, b = Image.composite(a.convert("RGB"), rim, solid).split()
    return Image.merge("RGBA", (r, g, b, al.filter(ImageFilter.MinFilter(3 if q == "wide" else 5))))

os.makedirs(APP, exist_ok=True)
for name, (src, q) in CUTS.items():
    if not os.path.exists(f"{HERE}/src/{src}.webp"): print("missing", src, name); continue
    im = cutout(src, q); im.save(f"{APP}/{name}.webp", quality=86, method=6); print(name, im.size)
Image.open(f"{HERE}/src/s7.webp").convert("RGB").crop(Q["wide"]).save(f"{APP}/sky.webp", quality=84, method=6)
