#!/usr/bin/env python3
"""Rasterize the Markt-Digest PWA icons from the committed SVGs.

Design: Libre Baskerville Bold monogram «MD» in paper (#F7F5F0) on ink
(#1A1A1A), with gold (#D4AF37) masthead rules — a small newspaper nameplate.
Source: icons/icon.svg and icons/icon-maskable.svg (glyph outlines, no font
needed at render time). Maskable versions keep the mark inside the central
80 % safe zone.

Requires Google Chrome (headless) to rasterize the SVG. Run from anywhere:

    python3 tools/make_icons.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import tempfile

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
ICONS = os.path.join(ROOT, "icons")
INK = "#1A1A1A"


def chrome_render(svg_text: str, pixel_size: int) -> Image.Image:
    tmp = tempfile.mkdtemp(prefix="mdicon-")
    try:
        html_path = os.path.join(tmp, "icon.html")
        png_path = os.path.join(tmp, "icon.png")
        inner = svg_text
        if inner.startswith("<?xml"):
            inner = inner.split("?>", 1)[1]
        html = f"""<!doctype html>
<html><head><meta charset="utf-8">
<style>
  html,body {{ margin:0; padding:0; width:{pixel_size}px; height:{pixel_size}px;
               overflow:hidden; background:{INK}; }}
  svg {{ display:block; width:{pixel_size}px; height:{pixel_size}px; }}
</style></head>
<body>{inner}</body></html>"""
        with open(html_path, "w") as f:
            f.write(html)
        cmd = [
            "google-chrome",
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--no-sandbox",
            "--force-device-scale-factor=1",
            f"--window-size={pixel_size},{pixel_size}",
            f"--screenshot={png_path}",
            f"file://{html_path}",
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        im = Image.open(png_path).convert("RGB")
        if im.size != (pixel_size, pixel_size):
            if im.size[0] >= pixel_size and im.size[1] >= pixel_size:
                im = im.crop((0, 0, pixel_size, pixel_size))
            else:
                im = im.resize((pixel_size, pixel_size), Image.Resampling.LANCZOS)
        return im
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    any_svg = open(os.path.join(ICONS, "icon.svg"), encoding="utf-8").read()
    mask_svg = open(os.path.join(ICONS, "icon-maskable.svg"), encoding="utf-8").read()
    # Also keep favicon.svg identical to the "any" mark
    with open(os.path.join(ICONS, "favicon.svg"), "w", encoding="utf-8") as f:
        f.write(any_svg)

    any_hi = chrome_render(any_svg, 2048)
    mask_hi = chrome_render(mask_svg, 2048)

    jobs = [
        ("icon-512.png", any_hi, 512),
        ("icon-192.png", any_hi, 192),
        ("apple-touch-icon.png", any_hi, 180),
        ("favicon-32.png", any_hi, 32),
        ("icon-maskable-512.png", mask_hi, 512),
        ("icon-maskable-192.png", mask_hi, 192),
    ]
    for name, master, size in jobs:
        im = master.resize((size, size), Image.Resampling.LANCZOS).convert("RGB")
        path = os.path.join(ICONS, name)
        im.save(path, "PNG", optimize=True)
        print("wrote", name, size, os.path.getsize(path))


if __name__ == "__main__":
    main()
