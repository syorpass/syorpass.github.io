# Build samples.html, a self-contained page that shows every live banner moving, with and without an avatar on it.
# usage: python samples.py
import base64, json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); APP = os.path.join(HERE, "../../app")
data = lambda path: "data:image/webp;base64," + base64.b64encode(open(f"{APP}/assets/{path}", "rb").read()).decode()
code = open(f"{APP}/frames.js", encoding="utf8").read()
code, n = re.subn(r"image\.src = `assets/frames/parts/[^`]+`;", "image.src = PARTS[name];", code); assert n == 1
LIST = [("rainy-day-review", "Rainy Day Review", "locker/carabao", "breezy", "He blocks the jeepney's splash like a hero. Then the wet dog shakes itself dry on him, and the roof pays the dog back."),
        ("summer-break", "Summer Break", "challenge/chick", "starter-ring", "The crab snips his hammock and he does not even wake up. A coconut pays the crab back, and the sea tidies up."),
        ("pasado-party", "Pasado Party", "challenge/cat", "perfect-100", "The PASADO tarp falls on the whole family. When it goes up again, the lechon is gone.")]
names = {p for block in re.findall(r'parts: \[([^\]]+)\]', code) for p in re.findall(r'"([^"]+)"', block)}
parts = {p: data(f"frames/parts/{p}.webp") for p in sorted(names) if os.path.exists(f"{APP}/assets/frames/parts/{p}.webp")}
page = """<!doctype html>
<html lang="en"><meta charset="utf-8"><title>Syorpass banners, last three</title>
<style>
body { margin: 0; padding: 28px 20px 40px; background: #17213a; color: #fff7ea; font: 600 17px/1.4 "Trebuchet MS", sans-serif; }
h1 { margin: 0 0 4px; font-size: 26px; text-align: center; } body > p { margin: 0 auto 24px; max-width: 60ch; text-align: center; color: #b9c2d6; font-weight: 400; }
main { display: grid; gap: 22px; max-width: 900px; margin: auto; }
section { display: grid; grid-template-columns: 1fr 320px; gap: 18px; align-items: start; padding: 18px; border-radius: 26px; background: #24324f; } @media (max-width: 760px) { section { grid-template-columns: 1fr; } }
h2 { margin: 10px 0 2px; font-size: 21px; } small { color: #b9c2d6; font-weight: 400; font-size: 15px; }
.wide { display: block; width: 100%; border-radius: 16px; } .card { position: relative; overflow: hidden; height: 236px; border-radius: 24px; background: #1c2741; } .card > .strip { display: block; width: 100%; }
.face { position: absolute; left: 50%; top: 61px; width: 190px; height: 190px; margin-left: -95px; } .face canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.face i { position: absolute; inset: 28.4%; border-radius: 50%; background: #3ee0a8; overflow: hidden; } .face img { position: absolute; left: -3%; bottom: -5%; width: 106%; }
</style>
<h1>The last three banners</h1><p>Left: the whole banner. Right: how it looks on your Me page, with an avatar and a border in front.</p><main></main>
<!-- Self-contained copy of app/frames.js with its pictures, for looking at only. -->
<script>const PARTS = """ + json.dumps(parts) + ";\n" + code + "</script>\n<script>\nconst LIST = " + json.dumps([(i, n, data(f + ".webp"), b, l) for i, n, f, b, l in LIST]) + """;
document.querySelector("main").innerHTML = LIST.map(([id, name, face, border, line]) => `<section><div><canvas class="wide" data-frame="${id}"></canvas><h2>${name}</h2><small>${line}</small></div><div class="card"><canvas class="strip" data-frame="${id}"></canvas><span class="face"><i><img src="${face}" alt=""></i><canvas data-frame="${border}"></canvas></span></div></section>`).join("");
CSC_FRAMES.start(document);
</script></html>
"""
open(os.path.join(HERE, "samples.html"), "w", encoding="utf8", newline="").write(page); print(len(page) // 1024, "KB")
