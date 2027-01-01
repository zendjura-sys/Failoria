"""Однаковий розмір усіх поз істоти, яку намальовано цілою (чудовисько, пухнастик).

python3 tools/pose_set.py rat /тека/з/малюнками 1000 floor =1.12 scared=1.1
Бере rat.png, rat_rage.png…, вирізає тло, підганяє масштаб («поза=скільки», «=1.12» — основна) і кладе game/images/rat.webp
та game/images/pose/rat/*.webp. floor — стоїть на підлозі, center — висить у повітрі. Ширина спільного полотна — третє слово.
Масштаб добираємо на око: голова має бути однакова в усіх позах.
"""

import pathlib
import sys

from cutout import WHOLE, cutout
from PIL import Image

who, folder, width, stand = sys.argv[1], pathlib.Path(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
zoom = {mood: float(value) for mood, value in (pair.split("=") for pair in sys.argv[5:])}
images = pathlib.Path(__file__).resolve().parent.parent / "game" / "images"
poses = {}
for path in [folder / f"{who}.png", *sorted(folder.glob(f"{who}_*.png"))]:
    source = Image.open(path)
    whole = cutout(source, WHOLE, (1100, round(1100 * source.height / source.width)))
    whole = whole.crop(whole.getchannel("A").point(lambda a: 255 * (a > 60)).getbbox())
    mood = path.stem[len(who) + 1 :]
    scale = zoom.get(mood, 1)
    poses[mood] = whole.resize((round(whole.width * scale), round(whole.height * scale)), Image.LANCZOS)
wide, tall = max(p.width for p in poses.values()), max(p.height for p in poses.values())
(images / "pose" / who).mkdir(parents=True, exist_ok=True)
for mood, pose in poses.items():
    sheet = Image.new("RGBA", (wide, tall))
    sheet.alpha_composite(pose, ((wide - pose.width) // 2, tall - pose.height if stand == "floor" else (tall - pose.height) // 2))
    if wide > width:
        sheet = sheet.resize((width, round(tall * width / wide)), Image.LANCZOS)
    sheet.save(images / (f"pose/{who}/{mood}.webp" if mood else f"{who}.webp"), quality=90, method=6)
print(who, sorted(poses))
