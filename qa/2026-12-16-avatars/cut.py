# Cut a ChatGPT avatar GIF (flat cream background) into a transparent animated WebP plus a still WebP.
# usage: python cut.py in.gif out-base   ->  out-base-a.webp (animated) and out-base.webp (first frame)
import sys
from PIL import Image, ImageSequence, ImageChops, ImageDraw, ImageMath

BG = (243, 230, 200)
SIZE, STILL = 200, 256
MAX_FRAMES = 24


def cut(frame):
    rgb = frame.convert("RGB")
    w, h = rgb.size
    # Sample the real background from the corners; ChatGPT's cream drifts a little from the asked hex.
    bg = tuple(sum(rgb.getpixel(p)[i] for p in [(2, 2), (w - 3, 2), (2, h - 3), (w - 3, h - 3)]) // 4 for i in range(3))
    r, g, b = ImageChops.difference(rgb, Image.new("RGB", rgb.size, bg)).split()
    d = ImageChops.lighter(ImageChops.lighter(r, g), b)
    soft = d.point(lambda v: max(0, min(255, (v - 10) * 255 // 22)))
    # Only background connected to the border goes transparent; cream inside the character stays.
    m = soft.point(lambda v: 0 if v < 100 else 255)
    for p in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if m.getpixel(p) == 0:
            ImageDraw.floodfill(m, p, 128)
    alpha = ImageChops.lighter(soft, m.point(lambda v: 0 if v == 128 else 255))
    # Remove the cream fringe: colour = (seen - (1 - a) * bg) / a.
    chans = []
    for c, k in zip(rgb.split(), bg):
        chans.append(ImageMath.lambda_eval(
            lambda e: e["convert"](e["min"](e["max"]((e["c"] - (255 - e["a"]) * k / 255.0) * 255.0 / e["max"](e["a"], 1), 0), 255), "L"),
            c=c.convert("F"), a=alpha.convert("F")))
    out = Image.merge("RGB", chans)
    out.putalpha(alpha)
    return out


def main(src, base):
    im = Image.open(src)
    durs, frames = [], []
    for f in ImageSequence.Iterator(im):
        durs.append(f.info.get("duration", 50))
        frames.append(cut(f))
    # One crop box for every frame so nothing jumps, squared and centred, a small margin.
    box = None
    for f in frames:
        bb = f.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
        box = bb if box is None else (min(box[0], bb[0]), min(box[1], bb[1]), max(box[2], bb[2]), max(box[3], bb[3]))
    side = int(max(box[2] - box[0], box[3] - box[1]) * 1.04)
    # Busts end in a flat cut; sit that cut on the bottom edge so the avatar circle can hide it.
    cx = (box[0] + box[2]) // 2
    crop = (cx - side // 2, box[3] - side, cx - side // 2 + side, box[3])
    sq = [f.crop(crop) for f in frames]
    # Keep at most MAX_FRAMES evenly spaced frames, each holding for the time of the frames it replaces.
    step = max(1, -(-len(sq) // MAX_FRAMES))
    anim = [f.resize((SIZE, SIZE), Image.LANCZOS) for f in sq[::step]]
    dd = [sum(durs[i:i + step]) for i in range(0, len(durs), step)]
    anim[0].save(base + "-a.webp", save_all=True, append_images=anim[1:], duration=dd, loop=0, quality=62, method=6, allow_mixed=True, minimize_size=True, background=(0, 0, 0, 0))
    sq[0].resize((STILL, STILL), Image.LANCZOS).save(base + ".webp", quality=86, method=6)
    print(base, len(frames), "frames", sum(durs), "ms")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
