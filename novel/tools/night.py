"""Вечірні версії денних місць: python3 tools/night.py. Темнішає все, крім вікон і ліхтарів.

Намалюють справжній вечір — поклади game/images/bg <місце>_night.jpg і прибери місце з PLACES нижче.
"""

import pathlib

import numpy as np
from PIL import Image

IMAGES = pathlib.Path(__file__).resolve().parent.parent / "game" / "images"
# windows: центр x, центр y, ширина, висота; lamps: x, y, радіус сяйва.
PLACES = {
    "roan_house": {
        "windows": [(x, y, w, h) for y, side, wide in ((330, 74, 82), (472, 74, 84)) for x, w, h in (
            [(x, 40, side) for x in (473, 534, 1386, 1446)])]
        + [(x, y, 50, 84) for x in (641, 743, 1180, 1281) for y in (314, 474)]
        + [(865, 278, 46, 98), (961, 278, 72, 96), (1057, 278, 46, 98)]
        + [(685, 198, 30, 44), (1237, 198, 30, 44), (513, 223, 26, 38), (1405, 223, 26, 38)],
        "lamps": [(857, 442, 190), (1065, 442, 190)],
    },
    "capital_gate": {
        "windows": [],
        "lamps": [(669, 580, 230), (1265, 580, 230), (87, 636, 170), (182, 652, 130), (256, 664, 100), (1872, 652, 170), (961, 650, 210)],
    },
}


def night(source, windows, lamps):
    day = np.asarray(source.convert("RGB")).astype(np.float32) / 255
    height, width = day.shape[:2]
    y, x = np.mgrid[:height, :width]
    light = day @ np.array([0.3, 0.59, 0.11], np.float32)
    dim = (day * 0.62 + light[..., None] * 0.38) * np.array([0.33, 0.4, 0.74], np.float32)
    red, green, blue = day[..., 0], day[..., 1], day[..., 2]
    # Небо: згори темніше, з кількома зорями.
    sky = np.clip((blue - 0.72) / 0.12, 0, 1) * np.clip((blue - red) / 0.25, 0, 1) * np.clip((420 - y) / 160, 0, 1)
    dim *= 1 - 0.45 * sky[..., None] * np.clip(1 - y / 520, 0, 1)[..., None]
    rng = np.random.default_rng(7)
    for sx, sy, size in zip(rng.integers(0, width, 150), rng.integers(0, 330, 150), rng.uniform(0.7, 1.5, 150)):
        if sky[sy, sx] > 0.7:
            box = np.s_[max(sy - 6, 0) : sy + 7, max(sx - 6, 0) : sx + 7]
            dim[box] += (np.exp(-((x[box] - sx) ** 2 + (y[box] - sy) ** 2) / size**2) * 0.75)[..., None]
    warm = np.array([1.0, 0.66, 0.28], np.float32)
    # Шибки: усе синювате чи темне в межах вікна світиться зсередини, рами лишаються.
    for cx, cy, w, h in windows:
        box = np.s_[cy - h // 2 : cy + h // 2, cx - w // 2 : cx + w // 2]
        pane = np.clip((blue[box] - red[box] + 0.06) / 0.12, 0, 1)[..., None]
        dim[box] = dim[box] * (1 - pane) + pane * np.array([1.0, 0.8, 0.42]) * (0.72 + 0.4 * light[box][..., None])
        lamps = [*lamps, (cx, cy, max(w, h) * 0.9)]
    glow = np.zeros((height, width), np.float32)
    for cx, cy, radius in lamps:
        glow = np.maximum(glow, np.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (radius * 0.55) ** 2))
    lit = day * warm * 0.95
    glow = (glow * 0.8 * (lit.max(-1) > dim.max(-1) * 0.8))[..., None]
    dim = dim * (1 - glow) + np.maximum(lit, dim * warm) * glow
    return Image.fromarray((np.clip(dim, 0, 1) * 255).round().astype(np.uint8))


if __name__ == "__main__":
    for name, spots in PLACES.items():
        night(Image.open(IMAGES / f"bg {name}.jpg"), **spots).save(IMAGES / f"bg {name}_night.jpg", quality=88, optimize=True)
        print(name)
