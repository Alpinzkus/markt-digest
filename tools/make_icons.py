#!/usr/bin/env python3
"""Generate the PWA icons (run once; icons are committed)."""
from PIL import Image, ImageDraw, ImageFont
import os

OUT = os.path.join(os.path.dirname(__file__), "..", "icons")
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"
BG, FG, ACC = (26, 26, 26), (247, 245, 240), (138, 180, 248)


def draw(size, maskable=False):
    img = Image.new("RGB", (size, size), BG)
    d = ImageDraw.Draw(img)
    # maskable: content must stay inside the central 80 % safe zone
    scale = 0.62 if maskable else 0.74
    box = size * scale
    font = ImageFont.truetype(FONT, int(box * 0.78))
    text = "M"
    l, t, r, b = d.textbbox((0, 0), text, font=font)
    w, h = r - l, b - t
    x = (size - w) / 2 - l
    y = (size - h) / 2 - t - size * 0.05
    d.text((x, y), text, font=font, fill=FG)
    # newspaper rule under the letter
    rule_w = box * 0.62
    rule_y = size * (0.5 + scale * 0.36)
    d.rectangle([(size - rule_w) / 2, rule_y, (size + rule_w) / 2, rule_y + max(2, size * 0.022)], fill=ACC)
    return img


for name, size, mask in [
    ("icon-192.png", 192, False),
    ("icon-512.png", 512, False),
    ("icon-maskable-512.png", 512, True),
    ("apple-touch-icon.png", 180, False),
    ("favicon-32.png", 32, False),
]:
    draw(size, mask).save(os.path.join(OUT, name), optimize=True)
    print("wrote", name)
