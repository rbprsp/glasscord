#!/usr/bin/env python3
"""Embed a wallpaper and its frosted copy into the theme.

usage: embed.py IMAGE THEME.css [BLUR]

BLUR is how frosted the panes are. 3 keeps shapes recognizable, 9 leaves only soft light.
"""
import base64, io, re, sys
from PIL import Image, ImageEnhance, ImageFilter, ImageOps

source, theme = sys.argv[1:3]
blur = float(sys.argv[3]) if len(sys.argv) > 3 else 9
sharp = ImageOps.fit(Image.open(source).convert("RGB"), (2560, 1600), Image.LANCZOS)

zoom = 1.05
w, h = 640, 400
big = sharp.resize((round(w * zoom), round(h * zoom)), Image.LANCZOS)
left, top = (big.width - w) // 2, (big.height - h) // 2
frost = big.filter(ImageFilter.GaussianBlur(blur)).crop((left, top, left + w, top + h))
frost = ImageEnhance.Color(frost).enhance(1.15)


def uri(image, quality):
    out = io.BytesIO()
    image.save(out, "WEBP", quality=quality, method=6)
    return "data:image/webp;base64," + base64.b64encode(out.getvalue()).decode()


css = open(theme).read()
for name, value in {"--gc-image": uri(sharp, 78), "--gc-frost": uri(frost, 90)}.items():
    css, n = re.subn(rf'(\n    {name}: url\(")[^"]*("\);)', lambda m: m[1] + value + m[2], css)
    if n != 1:
        sys.exit(f"{name} not found once in {theme}")
open(theme, "w").write(css)
print(f"embedded, theme is now {len(css) // 1024} KB")
