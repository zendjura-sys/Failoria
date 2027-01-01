"""Швидка перевірка сценарію без рушія: python3 tools/check.py (з теки novel).

Знаходить: рядок без трьох мов, один український текст із двома різними перекладами, вставку [змінна], якої бракує
в перекладі, та емоцію, якої в персонажа немає. Останній рядок скаже «усе гаразд».
"""

import glob
import os
import re
import sys

TEXT = {path: open(path, encoding="utf-8").read() for path in sorted(glob.glob("story/*.txt"))}
LOOK = open("game/look.rpy", encoding="utf-8").read()
STRING = re.compile(r'"((?:[^"\\]|\\.)*¦(?:[^"\\]|\\.)*)"')
errors = []


def translations():
    seen = {}
    for path, text in TEXT.items():
        menu = "00-" in path
        for raw in text.splitlines() if menu else [m[1] for m in STRING.finditer(text)]:
            if "¦" not in raw or raw.startswith("#"):
                continue
            parts = tuple(part.strip() for part in raw.split("¦"))
            if len(parts) != 3 or not all(parts):
                errors.append(f"{path}: потрібні три мови — {raw[:120]}")
                continue
            if seen.setdefault(parts[0], parts) != parts:
                errors.append(f"{path}: два переклади одного тексту — {seen[parts[0]]} і {parts}")
            for tag in re.findall(r"\[\w+\]", parts[0]):
                if not all(tag in part for part in parts):
                    errors.append(f"{path}: у перекладі немає {tag} — {raw[:120]}")
        if not menu:
            for match in re.finditer(r'^\s*(\w+ \w+ )?"[^¦"]*[а-яіїєґ][^¦"]*"', text, re.M):
                errors.append(f"{path}: рядок без перекладу — {match[0].strip()[:120]}")


def moods():
    newcomers = set(re.findall(r'"(\w+)": \("', LOOK[LOOK.index("define NEWCOMERS") : LOOK.index("define NEW_MOODS")]))
    common = set(re.findall(r'"(\w+)"', re.search(r"define NEW_MOODS = (.*)", LOOK)[1]))
    calm = dict(re.findall(r'"(\w+)": "(\w+)"', re.search(r"define CALM = (.*)", LOOK)[1]))

    def known(who):
        if who in newcomers:
            return common
        found = {os.path.basename(p)[:-5] for kind in ("pose", "face") for p in glob.glob(f"game/images/{kind}/{who}/*.webp") + glob.glob(f"game/images/{kind}/{who}_travel/*.webp")}
        found |= {calm[who]} if who in calm else set()
        found |= {"angry"} if who in ("dog", "dragon", "mimic", "slime", "goblin") else set()
        found |= {"calm"} if who in ("dragonling", "foxfire", "owl", "spirit") else set()
        return found | ({"smile"} if who == "hero" else set())

    images = {}
    for text in TEXT.values():
        images.update(re.findall(r'define (\w+) = Character\(.*?image="(\w+)"', text))
    images["mind"] = "elia"
    for path, text in TEXT.items():
        for number, line in enumerate(text.split("\n"), 1):
            show = re.match(r"\s+show (\w+) (\w+)", line)
            say = re.match(r'\s+(\w+) (\w+) "', line)
            if show and show[1] not in ("screen", "layer", "sparks"):
                who, mood = show[1], show[2]
            elif say and say[1] in images:
                who, mood = images[say[1]], say[2]
            else:
                continue
            if mood not in known(who):
                errors.append(f"{path}:{number}: у «{who}» немає емоції «{mood}»")


translations()
moods()
print("\n".join(errors) or "Сценарій: усе гаразд")
sys.exit(bool(errors))
