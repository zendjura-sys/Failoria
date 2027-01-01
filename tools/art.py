#!/usr/bin/env python3
"""Готує картинки сайту з матеріалів новели. Запуск: python3 tools/art.py <тека novel/game> [--force]
Потрібен Pillow. Нові позы додавайте в POSES, фони — самі (усі bg *.jpg)."""
import os, sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from PIL import Image

src = Path(sys.argv[1]); force = '--force' in sys.argv
out = Path(__file__).resolve().parent.parent / 'public/art/w'
POSES = {
    'hero': 'joy shock thoughtful proud shy confused', 'elia': 'joy confused shock shy proud sorry cry scared laugh thoughtful love sorrow',
    'toru': 'indifferent smile thoughtful angry laugh shock', 'kaede_travel': 'joy grateful cook proud shock shy',
    'flamira': 'smug joy rage shy laugh shock', 'marianna_travel': 'joy laugh sad shock shy angry', 'mirel': 'joy thoughtful shock angry laugh',
    'urara': 'indifferent smile angry shock proud thoughtful', 'sein': 'smug angry shock scared', 'lisa': 'laugh rage shock thoughtful',
    'nei': 'laugh confused angry', 'soara': 'smug shock gloomy', 'roan': 'joy smug shock sorry', 'sebas': 'smile proud shock',
    'jonathan': 'joy smug shock', 'king': 'laugh proud shock', 'healer': 'smile thoughtful shock angry', 'guard': 'thoughtful laugh shock',
    'cook': 'laugh love cry shock', 'smith': 'laugh shock sad', 'merchant': 'joy smug cry', 'tailor': 'proud love angry', 'goblin': 'joy scared cry smug',
    'archivist': 'thoughtful angry laugh', 'fate': 'smile laugh thoughtful', 'elia_mini': 'joy sweet angry cry', 'panta': 'joy soap sleep carry', 'rozuke': 'joy sneeze sleep proud',
    'spirit': 'smug laugh offended', 'dragon': 'indifferent rage scared', 'dog': 'indifferent rage scared', 'rat': 'confused rage scared', 'skeleton': 'rage scared smug',
    'minotaur': 'rage scared smug', 'golem': 'confused rage scared', 'mushroom': 'confused rage scared', 'kraken': 'confused rage scared', 'ant': 'confused rage scared',
    'ant_queen': 'rage scared smug', 'slime': 'indifferent rage scared', 'demon_soldier': 'rage scared smug', 'wolfrider': 'rage scared smug', 'mimic': 'indifferent rage scared', 'ceratops': 'confused rage scared', 'bandit': 'cry scared shock',
}

def save(im, to, **kw):
    to.parent.mkdir(parents=True, exist_ok=True); im.save(to, 'WEBP', method=6, **kw)

def job(a):
    kind, f, to = a
    if to.exists() and not force: return
    im = Image.open(f)
    if kind == 'bg':
        im = im.convert('RGB'); save(im, to, quality=80)
        save(im.resize((640, 360), Image.LANCZOS), to.with_name(to.stem + '-s.webp'), quality=74)
    elif kind == 'pose':
        im = im.convert('RGBA'); im = im.crop(im.getbbox()); im.thumbnail((720, 820), Image.LANCZOS); save(im, to, quality=82)
    else:
        im = im.convert('RGBA'); im.thumbnail((176, 176), Image.LANCZOS); save(im, to, quality=84)

jobs = [('bg', f, out / 'bg' / (f.stem[3:].replace(' ', '_') + '.webp')) for f in sorted((src / 'images').glob('bg *.jpg'))]
jobs += [('bg', src / 'images/cover.jpg', out / 'bg/cover.webp')]
for who, names in POSES.items():
    base = src / f'images/{who}.webp'
    jobs.append(('pose', base, out / 'cast' / who / 'base.webp'))
    for n in names.split():
        f = src / f'images/pose/{who}/{n}.webp'
        if f.exists(): jobs.append(('pose', f, out / 'cast' / who / f'{n}.webp'))
        else: print('нема', who, n)
jobs += [('icon', f, out / 'icon' / (f.stem + '.webp')) for d in ('skill', 'item') for f in sorted((src / f'images/{d}').glob('*.png'))]
if __name__ == '__main__':
    with ProcessPoolExecutor() as p: list(p.map(job, jobs, chunksize=4))
    print(len(jobs), 'файлів,', sum(f.stat().st_size for f in out.rglob('*.webp')) // 1048576, 'МіБ')
