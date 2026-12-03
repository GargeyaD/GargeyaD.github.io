"""Screenshot-diff the generated site (dist/) against the original single-file page.

Usage: python3 test/visual_diff.py            (needs dist/ built and `node scripts/serve.js` running on :4173)
Writes side-by-side/diff images to test/out/ and exits non-zero if any page differs by more than THRESHOLD.
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "test" / "out"
OUT.mkdir(exist_ok=True)
ORIGINAL = (ROOT / "reference" / "original-index.html").as_uri()
NEW = "http://localhost:4173"
THRESHOLD = 0.001  # fraction of differing pixels tolerated per page
VIEWPORTS = {"desktop": (1280, 800), "tablet": (820, 1000), "mobile": (390, 844)}

site = json.loads((ROOT / "content" / "site.json").read_text())
ids = [p["id"] for c in site["categories"] for p in c["projects"]]
PAGES = [("home", "", "/")] + [("projects", "#projects", "/projects/")] + [
    (f"detail-{i}", f"#project/{i}", f"/projects/{i}/") for i in ids
]


def shot(browser, url, size, path, fix_original=False):
    ctx = browser.new_context(viewport={"width": size[0], "height": size[1]}, reduced_motion="reduce")
    page = ctx.new_page()
    page.route("**/fonts.g*/**", lambda r: r.abort())  # sandbox is offline; both sides fall back identically
    page.goto(url, wait_until="load")
    page.add_style_tag(content="html{scroll-behavior:auto !important}")
    if fix_original and "#projects" in url:
        # The original has a bug: the Projects-page cards read p._index from raw SITE objects that never got one,
        # so placeholders say "PROJECT undefined". The new site fixes this; patch the original so we compare like for like.
        page.evaluate("SITE.categories.forEach(c=>c.projects.forEach(p=>{p._index=byId(p.id)._index})); setCategory(currentCategory)")
    page.wait_for_timeout(250)
    page.screenshot(path=str(path), full_page=True)
    ctx.close()


def compare(a_path, b_path, diff_path):
    a, b = Image.open(a_path).convert("RGB"), Image.open(b_path).convert("RGB")
    if a.size != b.size:
        return None, f"size differs: original {a.size} vs new {b.size}"
    d = np.asarray(ImageChops.difference(a, b)).sum(axis=2) > 24
    frac = d.mean()
    if frac:
        ys, xs = np.where(d)
        Image.fromarray((d * 255).astype("uint8")).save(diff_path)
        return frac, f"bbox x{xs.min()}-{xs.max()} y{ys.min()}-{ys.max()}"
    return 0.0, ""


failures = 0
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for vp, size in VIEWPORTS.items():
        for name, orig_hash, new_path in PAGES:
            tag = f"{vp}-{name}"
            a, b, d = OUT / f"{tag}.orig.png", OUT / f"{tag}.new.png", OUT / f"{tag}.diff.png"
            shot(browser, ORIGINAL + orig_hash, size, a, fix_original=True)
            shot(browser, NEW + new_path, size, b)
            frac, note = compare(a, b, d)
            ok = frac is not None and frac <= THRESHOLD
            failures += not ok
            pct = "n/a" if frac is None else f"{frac * 100:.3f}%"
            print(f"{'PASS' if ok else 'FAIL'}  {tag:38s} diff {pct:>8s}  {note}")
    browser.close()

print(f"\n{failures} page(s) over threshold")
sys.exit(1 if failures else 0)
