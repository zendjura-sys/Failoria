"""Draws the small pictures of examples/demo_stage: tiles, a turning coin and a spark. Our own work."""
import math
from pathlib import Path
import random
from PIL import Image, ImageDraw, ImageFilter

to = Path(__file__).resolve().parents[1] / 'examples/demo_stage/pictures'
K = 4  # Drawn four times larger, then reduced: smooth edges.
random.seed(7)

def shade(c, k):
    return tuple(max(0, min(255, int(v * k))) for v in c) + (255,)

def block(draw, x, top, color, lift):
    """An isometric block: the cell is 64x32, the picture is 64x64, the floor lies at its bottom."""
    w, h, floor = 64 * K, 32 * K, 64 * K - 32 * K
    y = floor - lift * K
    p = [(x + w / 2, y), (x + w, y + h / 2), (x + w / 2, y + h), (x, y + h / 2)]
    if lift:
        d = lift * K
        draw.polygon([p[3], p[2], (p[2][0], p[2][1] + d), (p[3][0], p[3][1] + d)], fill=shade(color, .62))
        draw.polygon([p[2], p[1], (p[1][0], p[1][1] + d), (p[2][0], p[2][1] + d)], fill=shade(color, .8))
    draw.polygon(p, fill=shade(color, 1))
    for _ in range(26):
        a, b = random.random(), random.random()
        px = p[3][0] + (a + b) * w / 2
        py = p[3][1] + (b - a) * h / 2
        draw.line([(px, py), (px, py - 2 * K)], fill=shade(color, random.uniform(.85, 1.18)), width=K)

kinds = [((116, 168, 92), 0), ((196, 170, 122), 0), ((74, 128, 184), 0), ((150, 146, 160), 24), ((92, 140, 78), 12)]
sheet = Image.new('RGBA', (64 * K * len(kinds), 64 * K))
for i, (color, lift) in enumerate(kinds):
    block(ImageDraw.Draw(sheet), i * 64 * K, 0, color, lift)
sheet.resize((64 * len(kinds), 64), Image.LANCZOS).save(to / 'tiles.png')

coin = Image.new('RGBA', (48 * K * 8, 48 * K))
draw = ImageDraw.Draw(coin)
for i in range(8):
    half = abs(math.cos(i * math.pi / 8)) * 20 * K + 2 * K
    cx, cy, r = (i * 48 + 24) * K, 24 * K, 20 * K
    draw.ellipse([cx - half, cy - r, cx + half, cy + r], fill=(176, 118, 34, 255))
    draw.ellipse([cx - half * .86, cy - r * .9, cx + half * .86, cy + r * .9], fill=(246, 200, 88, 255))
    draw.ellipse([cx - half * .5, cy - r * .55, cx + half * .5, cy + r * .55], fill=(214, 156, 52, 255))
coin.resize((48 * 8, 48), Image.LANCZOS).save(to / 'coin.png')

spark = Image.new('RGBA', (64, 64), (255, 255, 255, 0))
for y in range(64):
    for x in range(64):
        d = math.hypot(x - 31.5, y - 31.5) / 32
        spark.putpixel((x, y), (255, 255, 255, int(255 * max(0, 1 - d) ** 2)))
spark.save(to / 'spark.png')
