# Cut a border frame painted on flat magenta (#ff00ff, also inside the opening) into a transparent WebP.
# usage: python cut.py <name>.png ...       ->  <name>.webp, the still
#        python cut.py gif/<name>.gif ...   ->  <name>-a.webp, animated, every frame cropped like its first
# Output is square with the opening centred and HOLE of the width wide.
import math, os, sys
from PIL import Image, ImageChops, ImageMath, ImageSequence

STILL, ANIM, HOLE = 480, 320, 0.42
ANIM_MS = 80  # every other frame of ChatGPT's 40 ms GIFs; keeps files small
KEY = (255, 0, 255)


def key(im):
    im = im.convert("RGB")
    r, g, b = ImageChops.difference(im, Image.new("RGB", im.size, KEY)).split()
    alpha = ImageChops.lighter(ImageChops.lighter(r, g), b).point(lambda v: max(0, min(255, (v - 40) * 255 // 50)))
    # Colour = (seen - (1 - a) * key) / a takes the magenta out of soft edges.
    chans = [ImageMath.lambda_eval(lambda e: e["convert"](e["min"](e["max"]((e["c"] - (255 - e["a"]) * k / 255.0) * 255.0 / e["max"](e["a"], 1), 0), 255), "L"),
                                   c=c.convert("F"), a=alpha.convert("F")) for c, k in zip(im.split(), KEY)]
    # Left-over magenta in glows: where red and blue match and both rise above green, take that rise off both.
    r2, g2, b2 = chans
    m = ImageChops.subtract(ImageChops.darker(r2, b2), g2)
    m = ImageChops.multiply(m, ImageChops.difference(r2, b2).point(lambda v: 255 if v < 60 else 0))
    art = Image.merge("RGB", [ImageChops.subtract(r2, m), g2, ImageChops.subtract(b2, m)])
    art.putalpha(alpha)
    return art


def opening_box(art):
    alpha = art.getchannel("A")
    W, H = art.size

    def walk(dx, dy, x0, y0):
        x, y = x0, y0
        while 0 <= x < W and 0 <= y < H and alpha.getpixel((int(x), int(y))) < 128:
            x += dx; y += dy
        return x, y

    # The opening: start at the image centre, re-centre from straight walks, then the nearest rim over 72 directions.
    hx, hy = W / 2, H / 2
    for _ in range(2):
        hx = (walk(-1, 0, hx, hy)[0] + walk(1, 0, hx, hy)[0]) / 2
        hy = (walk(0, -1, hx, hy)[1] + walk(0, 1, hx, hy)[1]) / 2
    rad = min(math.hypot(x - hx, y - hy) for x, y in (walk(math.cos(t * math.pi / 36), math.sin(t * math.pi / 36), hx, hy) for t in range(72)))
    side = 2 * rad / HOLE
    bb = alpha.point(lambda v: 255 if v > 128 else 0).getbbox()
    box = (round(hx - side / 2), round(hy - side / 2), round(hx + side / 2), round(hy + side / 2))
    lost = max(box[0] - bb[0], box[1] - bb[1], bb[2] - box[2], bb[3] - box[3], 0)
    return box, f"opening r={rad:.0f}px of {W}, centre ({hx:.0f},{hy:.0f}), lost {lost}px past the square"


for src in sys.argv[1:]:
    name = os.path.splitext(os.path.basename(src))[0]
    if src.lower().endswith(".gif"):
        gif = Image.open(src)
        step = max(1, round(ANIM_MS / gif.info.get("duration", 40)))
        frames = [key(f) for i, f in enumerate(ImageSequence.Iterator(gif)) if i % step == 0]
        box, note = opening_box(frames[0])
        frames = [f.crop(box).resize((ANIM, ANIM), Image.LANCZOS) for f in frames]
        out = f"{name}-a.webp"
        frames[0].save(out, save_all=True, append_images=frames[1:], duration=ANIM_MS, loop=0, quality=70, method=6, allow_mixed=True, minimize_size=True)
        print(f"{out}: {len(frames)} frames, {os.path.getsize(out) // 1024} KB, {note}")
    else:
        art = key(Image.open(src))
        box, note = opening_box(art)
        out = f"{name}.webp"
        art.crop(box).resize((STILL, STILL), Image.LANCZOS).save(out, quality=88, method=6)
        print(f"{out}: {note}")
