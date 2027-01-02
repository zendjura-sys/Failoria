"""Збирає приклад мода mods/lantern.zip: свій герой, своє місце, вибір, змінні, музика гри. Три мови.

python3 tools/mod_sample.py
Той самий архів лежить на сайті у «Розробникам → Моди»; тест routes.mods проходить його до кінця.
"""
import io
import json
import pathlib
import zipfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

ROOT = pathlib.Path(__file__).resolve().parent.parent
BIG = 2  # малюємо вдвічі більшим, щоб краї були гладкі

CARD = {
    "game": "wrong-system", "format": 1, "id": "lantern", "version": "1.0", "author": "GCDEV Studio",
    "name": "Ліхтар на причалі¦Фонарь на причале¦The Lantern on the Pier",
    "about": "Приклад мода: коротка історія на дві розв’язки. Розпакуй, подивися, зроби свою."
             "¦Пример мода: короткая история с двумя развязками. Распакуй, посмотри, сделай свою."
             "¦A sample mod: a short story with two endings. Unpack it, look inside, make your own.",
    "cover": "cover", "start": "start",
}

STORY = """\
# Рядок із # — нотатка для себе, у грі її не видно.
# Три мови в одному рядку розділяє знак ¦. Можна писати й однією мовою.

hero lumi "Люмі¦Люми¦Lumi" #ffd98a

label start
title Мод-приклад¦Мод-пример¦Sample mod | Ліхтар на причалі¦Фонарь на причале¦The Lantern on the Pier | pier | page
set oil 1
scene pier dissolve
music shore_theme
ambience surf
> Ніч. Старий причал. Єдиний ліхтар блимає, наче хоче щось сказати.¦Ночь. Старый причал. Единственный фонарь мигает, будто хочет что-то сказать.¦Night. An old pier. The only lantern flickers as if it wants to say something.
show lumi center
sound chime
lumi: Нарешті хтось прийшов! Я Люмі, вогник із цього ліхтаря. А тебе як звати?¦Наконец-то кто-то пришёл! Я Люми, огонёк из этого фонаря. А тебя как зовут?¦Someone came at last! I'm Lumi, the light of this lantern. And what is your name?
ask hero Твоє ім’я¦Твоё имя¦Your name
me smile: {hero}. Приємно познайомитися.¦{hero}. Приятно познакомиться.¦{hero}. Nice to meet you.
lumi sad: {hero}, корабель заблукав у тумані, а олії в мене лишилося {b}{oil}{/b} крапля.¦{hero}, корабль заблудился в тумане, а масла у меня осталась {b}{oil}{/b} капля.¦{hero}, a ship is lost in the fog, and I have only {b}{oil}{/b} drop of oil left.

label ask_around
choice Що робити?¦Что делать?¦What do you do?
* Пошукати олію в шафці біля ліхтаря¦Поискать масло в шкафчике у фонаря¦Look for oil in the box by the lantern -> box if oil < 3
* Засвітити ліхтар¦Зажечь фонарь¦Light the lantern -> light

label box
add oil 2
sound wood
> У шафці стоїть пляшечка. Тепер крапель {oil}.¦В шкафчике стоит бутылочка. Теперь капель {oil}.¦There is a small bottle in the box. Now there are {oil} drops.
jump ask_around

label light
shake
if oil >= 3 -> bright
lumi sad: Я світив, скільки міг… Корабель зачекає до ранку.¦Я светил, сколько мог… Корабль подождёт до утра.¦I shone as long as I could… The ship will wait until morning.
hide lumi
> Ти лишаєшся поруч, доки не сходить сонце.¦Ты остаёшься рядом, пока не взойдёт солнце.¦You stay close until the sun comes up.
end

label bright
scene pier_bright dissolve
show lumi joy center
lumi joy: Видно аж до самого обрію! Корабель повертає до берега!¦Видно до самого горизонта! Корабль поворачивает к берегу!¦You can see all the way to the horizon! The ship is turning to shore!
me joy: Гарна робота, Люмі.¦Хорошая работа, Люми.¦Good job, Lumi.
> Кінець. А тепер напиши свою історію.¦Конец. А теперь напиши свою историю.¦The end. Now write a story of your own.
end
"""


def pier(bright):
    """The lake of chapter 14 without the picnic: at night for the start, at dawn for the good ending."""
    lake = Image.open(ROOT / ("game/images/bg lake_sunset.jpg" if bright else "game/images/bg lake_day.jpg")).convert("RGB")
    picture = lake.crop((640, 40, 1920, 760))
    if bright:
        return picture
    grey = ImageOps.colorize(ImageOps.grayscale(picture), (3, 5, 20), (128, 146, 214), (26, 36, 88))
    picture = Image.blend(picture.point(lambda v: v * 0.3), grey, 0.8)
    light = Image.new("L", picture.size)
    ImageDraw.Draw(light).ellipse([950, 120, 1250, 420], fill=255)
    light = light.filter(ImageFilter.GaussianBlur(60))
    warm = ImageChops.multiply(lake.crop((640, 40, 1920, 760)), Image.new("RGB", picture.size, (255, 196, 110)))
    return Image.composite(warm, picture, light)


def lumi(mood):
    side = 720 * BIG
    halo = Image.new("L", (side, side))
    ImageDraw.Draw(halo).ellipse([90 * BIG, 110 * BIG, 630 * BIG, 650 * BIG], fill=150)
    halo = halo.filter(ImageFilter.GaussianBlur(50 * BIG))
    picture = Image.new("RGBA", (side, side), (255, 206, 110, 0))
    picture.putalpha(halo)
    draw = ImageDraw.Draw(picture)

    def oval(x, y, w, h, fill):
        draw.ellipse([(x - w) * BIG, (y - h) * BIG, (x + w) * BIG, (y + h) * BIG], fill=fill)

    # Крапля вогню: кругле тіло й загнутий язичок.
    draw.polygon([(p[0] * BIG, p[1] * BIG) for p in ((228, 330), (270, 220), (330, 150), (400, 96), (388, 176), (430, 230), (480, 290), (494, 340))], fill="#ffb84d")
    oval(360, 400, 160, 160, "#ffb84d")
    oval(360, 420, 126, 126, "#ffe08c")
    for x in (308, 412):
        if mood == "joy":
            draw.arc([(x - 24) * BIG, 376 * BIG, (x + 24) * BIG, 424 * BIG], 200, 340, fill="#5a3216", width=9 * BIG)
        else:
            oval(x, 404, 17, 24, "#5a3216")
            oval(x + 5, 395, 6, 8, "#fffbe8")
        oval(x + (28 if x > 360 else -28), 444, 20, 11, "#ff9f6b")
    if mood == "joy":
        draw.pieslice([328 * BIG, 418 * BIG, 392 * BIG, 482 * BIG], 0, 180, fill="#a8442c")
    elif mood == "sad":
        draw.arc([336 * BIG, 456 * BIG, 384 * BIG, 494 * BIG], 200, 340, fill="#5a3216", width=7 * BIG)
        oval(306, 446, 8, 13, "#8fd0ff")
    else:
        draw.arc([332 * BIG, 420 * BIG, 388 * BIG, 468 * BIG], 25, 155, fill="#5a3216", width=7 * BIG)
    return picture.resize((720, 720), Image.LANCZOS)


def packed(picture, kind):
    out = io.BytesIO()
    picture.save(out, kind, quality=86)
    return out.getvalue()


night, dawn = pier(False), pier(True)
cover = night.copy()
friend = lumi("calm").resize((520, 520), Image.LANCZOS)
cover.paste(friend, (190, 110), friend)
files = {
    "mod.json": json.dumps(CARD, ensure_ascii=False, indent=2).encode(),
    "story/01-lantern.txt": STORY.encode(),
    "images/cover.jpg": packed(cover.resize((736, 414), Image.LANCZOS), "JPEG"),
    "images/pier.jpg": packed(night, "JPEG"),
    "images/pier_bright.jpg": packed(dawn, "JPEG"),
    "images/lumi.webp": packed(lumi("calm"), "WEBP"),
    "images/lumi_joy.webp": packed(lumi("joy"), "WEBP"),
    "images/lumi_sad.webp": packed(lumi("sad"), "WEBP"),
}
target = ROOT / "mods/lantern.zip"
target.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as pack:
    for name, data in files.items():
        # Стала дата: той самий код дає той самий файл.
        pack.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), data, zipfile.ZIP_DEFLATED)
print(target.relative_to(ROOT), target.stat().st_size // 1024, "КБ")
