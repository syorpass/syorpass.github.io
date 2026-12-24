# Build ideas.html: two idea pictures for each of the last three banners, to pick from before animating.
# usage: python ideas.py   (pictures: ideas/<name>.webp)
import base64, os
HERE = os.path.dirname(os.path.abspath(__file__))
data = lambda n: "data:image/webp;base64," + base64.b64encode(open(f"{HERE}/ideas/{n}.webp", "rb").read()).decode()
LIST = [("Rainy Day Review", [("rainy-a", "A. The duck", "A gust flips the umbrella and it fills like a bowl. The duck holds it up, it gets heavier and heavier, then it all comes down."),
                              ("rainy-b", "B. The waiting shed", "He blocks the jeepney's splash like a hero. Then the wet dog next to him shakes itself dry.")]),
        ("Summer Break", [("summer-a", "A. The crab", "The crab puts the flag on its perfect sandcastle and takes a bow. The wave comes. It starts again."),
                          ("summer-b", "B. The hammock", "He naps under his reviewer. The crab snips the rope, he drops, and he keeps on sleeping.")]),
        ("Pasado Party", [("pasado-a", "A. The letters", "The big letters tip over one by one. He catches the last one just in time, then it falls the other way."),
                          ("pasado-b", "B. The tarpaulin", "The titos hang the big PASADO tarp. One rope slips and it drops on the whole family, who keep dancing under it.")])]
card = lambda n, name, line: f'<figure><img src="{data(n)}" alt=""><figcaption><b>{name}</b>{line}</figcaption></figure>'
page = """<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Syorpass: ideas for the last three banners</title>
<style>
body { margin: 0; padding: 28px 20px 40px; background: #17213a; color: #fff7ea; font: 400 17px/1.45 "Trebuchet MS", sans-serif; }
h1 { margin: 0 0 24px; font-size: 26px; text-align: center; } h2 { margin: 0 0 12px; font-size: 22px; }
section { max-width: 1100px; margin: 0 auto 32px; } section > div { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr)); gap: 18px; }
figure { margin: 0; border-radius: 22px; overflow: hidden; background: #24324f; } img { display: block; width: 100%; aspect-ratio: 3 / 2; object-fit: cover; }
figcaption { padding: 14px 18px 18px; color: #d6dcea; } figcaption b { display: block; color: #fff7ea; font-size: 19px; }
</style>
<h1>Pick one for each banner</h1>""" + "".join(f"<section><h2>{t}</h2><div>{''.join(card(*c) for c in cs)}</div></section>" for t, cs in LIST) + "</html>\n"
open(f"{HERE}/ideas.html", "w", encoding="utf8", newline="").write(page); print(len(page) // 1024, "KB")
