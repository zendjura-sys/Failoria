"""Cuts the anime drawings of items, skills and moves from sheets/*.webp, no background.
python3 Valkyrie/failoria/art/build.py [sheet…] — cuts all sheets or the named ones, writes item/*.webp and skill/*.webp beside this file (needs Pillow).
A new drawing: add a sheet with a transparent background and its names below, row by row."""
import sys
from pathlib import Path
from PIL import Image

SHEETS = { # sheet: columns, rows, names
    'items-1': (4, 4, 'acid amulet antidote bag bite bomb candy card cloak coin contract dodge egg elixir fan fang'),
    'items-2': (4, 4, 'leap letter lock map mask_ring meat medal pass potion ring scale seal shampoo spores stun sword'),
    'skills': (5, 4, 'whitegold blade charm chef dash detector double dragon flurry hidden '
                     'language luck magnet oath shield spirit storage sync tea truck'),
    'skills-2': (4, 3, 'campfire sacks whistle socks broom sniff knot steps grin fist herbs ledger'),
    'skills-3': (4, 3, 'stance fang tutor regen duet beast storm bark muse comet phoenix mirror'),
    # Waiting for the second act: the story does not use them yet.
    'items-3': (4, 4, 'mask cookies paddle core armor mead key_any scroll mochi crystal egg_blue invitation keys net straw_hat ring_ward'),
    'items-4': (4, 4, 'club arrow beam roots grave dark tail axes bouquet locket lantern quill needles bun heart_scale tickets'),
}
SIZE, BODY = 256, 250

def gap(column, y):
    """The emptiest line near y: rows of a sheet are never perfectly even."""
    if y < 1 or y > column.height - 1: return round(y)
    ink = list(column.getchannel('A').resize((1, column.height), Image.BOX).tobytes())
    return min(range(round(y) - 26, round(y) + 26), key=lambda line: (ink[line], abs(line - y)))

def main():
    here = Path(__file__).resolve().parent
    for sheet, (columns, rows, names) in SHEETS.items():
        if sys.argv[1:] and sheet not in sys.argv[1:]: continue
        whole = Image.open(here / f'sheets/{sheet}.webp').convert('RGBA')
        w, h = whole.width / columns, whole.height / rows
        for i, name in enumerate(names.split()):
            x, row = round(i % columns * w), i // columns
            column = whole.crop((x, 0, round(x + w), whole.height))
            drawing = column.crop((0, gap(column, row * h), column.width, gap(column, (row + 1) * h)))
            drawing = drawing.crop(drawing.getchannel('A').point(lambda a: 255 * (a > 90)).getbbox())
            k = BODY / max(drawing.size)
            drawing = drawing.resize((round(drawing.width * k), round(drawing.height * k)), Image.LANCZOS)
            layer = Image.new('RGBA', (SIZE, SIZE))
            layer.paste(drawing, ((SIZE - drawing.width) // 2, (SIZE - drawing.height) // 2))
            kind = 'skill' if sheet.startswith('skills') and name != 'whitegold' else 'item'
            (here / kind).mkdir(exist_ok=True)
            layer.save(here / kind / f'{name}.webp', quality=90, method=4)

if __name__ == '__main__':
    main()
