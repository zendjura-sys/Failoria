"""Збирає звуки з чужих записів: python3 -I sound_pack.py ТЕКА_ЗАПИСІВ ТЕКА_МУЗИКИ game/audio [назва ...]

Записи — <номер Freesound>.wav з набору FSD50K, музика — mp3 з incompetech.com. Автори й ліцензії: docs/licenses.md.
Кожен рядок нижче каже, який шматок запису взяти й що з ним зробити. Гучність вирівнюється в кінці.
"""
import pathlib
import subprocess
import sys

import numpy as np

SR = 44100
raw, music, out = map(pathlib.Path, sys.argv[1:4])
only = sys.argv[4:]


def load(path, channels=1):
    b = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-ac", str(channels), "-ar", str(SR), "-f", "f32le", "-"],
                       capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).astype(float).reshape(-1, channels)


def band(x, low, high):
    f = np.fft.rfftfreq(len(x), 1 / SR)[:, None]
    gain = 1 / np.sqrt((1 + (low / np.maximum(f, 1)) ** 6) * (1 + (f / high) ** 6))
    return np.fft.irfft(np.fft.rfft(x, axis=0) * gain, len(x), axis=0)


def seg(key, a=0.0, b=None, low=40, high=18000, pitch=1.0, fade=(0.008, 0.08), channels=1):
    """Шматок запису від a до b секунд; pitch < 1 — нижче й повільніше."""
    x = load(raw / f"{key}.wav", channels)[int(a * SR):int(b * SR) if b else None]
    x = band(x, low, high)
    if pitch != 1:
        at = np.arange(0, len(x) - 1, pitch)
        x = np.stack([np.interp(at, np.arange(len(x)), c) for c in x.T], 1)
    i, o = (int(s * SR) for s in fade)
    x[:i] *= np.linspace(0, 1, i)[:, None]
    x[-o:] *= np.linspace(1, 0, o)[:, None]
    return x / np.abs(x).max()


def mix(*parts):
    """(звук, початок у секундах, гучність)"""
    n = max(int(at * SR) + len(x) for x, at, _ in parts)
    r = np.zeros((n, parts[0][0].shape[1]))
    for x, at, gain in parts:
        i = int(at * SR)
        r[i:i + len(x)] += x * gain
    return r


def loop(x, seconds):
    """Кінець плавно переходить у початок, тож клацання на стику немає."""
    n = int(seconds * SR)
    t = np.linspace(0, np.pi / 2, n)[:, None]
    return np.concatenate([x[-n:] * np.cos(t) + x[:n] * np.sin(t), x[n:-n]])


def tune(title, start, length):
    """Кільце з музики: шукає місце, де мелодія звучить так само, як на початку, і зшиває там."""
    x = load(music / f"{title}.mp3", 2)
    hop = 1024
    m = x.mean(1)
    spec = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(m, 4096)[::hop] * np.hanning(4096), axis=1))[:, 4:400]
    spec = np.log1p(spec * 20)
    spec -= spec.mean(1, keepdims=True)
    spec /= np.linalg.norm(spec, axis=1, keepdims=True) + 1e-9
    w, best = int(4 * SR / hop), (0, 0, 0)
    for a in range(int(start * SR / hop), int((start + 16) * SR / hop), 8):
        lo, hi = (int((length + d) * SR / hop) + a for d in (-30, 30))
        for b in range(lo, min(hi, len(spec) - w - 40)):
            best = max(best, (float((spec[a:a + w:3] * spec[b:b + w:3]).sum(1).mean()), a, b))
    score, a, b = best
    # Точне місце — за самою хвилею.
    one = m[a * hop:a * hop + SR]
    two = m[b * hop - 3000:b * hop + SR + 3000]
    c = np.fft.irfft(np.fft.rfft(two, 2 ** 17) * np.conj(np.fft.rfft(one, 2 ** 17)))[:6000]
    end = b * hop - 3000 + int(np.argmax(c))
    begin, n = a * hop, int(0.35 * SR)
    print(f"   {title}: кільце {(end - begin) / SR:.1f} с, схожість стику {score:.2f}")
    t = np.linspace(0, np.pi / 2, n)[:, None]
    body = x[begin:end].copy()
    body[:n] = body[:n] * np.sin(t) + x[end:end + n] * np.cos(t)
    return body


def steps(key, a, b):
    return seg(key, a, b, low=220, fade=(0.02, 0.15))


# назва: (звук, гучність найгучнішої третини у дБ). Ефекти близько -15, природа -26…-32.
MADE = {
    # --- аварія на початку
    "street": (lambda: loop(seg(396488, 0.3, 11.8, channels=2, high=9000), 1.5), -31),
    "truck": (lambda: mix((seg(406194, 7.2, 9.3, fade=(0.7, 0.3)), 0, 0.8), (seg(68999, 0.26, 1.9, fade=(0.02, 0.4)), 0.3, 0.75),
                          (seg(426021, 0.12, 1.4, fade=(0.1, 0.05)), 0.8, 0.9)), -11.5),
    "crash": (lambda: mix((seg(426021, 1.38, 3.3, fade=(0.001, 0.6)), 0, 1), (seg(332058, 0, 0.9, fade=(0.001, 0.6)), 0.0, 0.35),
                          (seg(389793, 0.1, 2.0, fade=(0.001, 0.4)), 0.12, 0.45)), -12),
    # --- звірі й вороги
    "howl": (lambda: seg(398430, 0.95, 5.9, fade=(0.1, 1.2)), -18),
    "bark": (lambda: seg(418156, 7.88, 9.3, low=90, fade=(0.01, 0.15)), -15),
    "roar": (lambda: mix((seg(320345, 2.9, 5.5, fade=(0.02, 0.9)), 0, 1), (seg(320345, 2.9, 5.0, pitch=0.7, fade=(0.03, 1.0)), 0.02, 0.6)), -11.5),
    "goblin": (lambda: seg(202096, 0.36, 2.05, low=120), -15),
    "rats": (lambda: seg(143125, 5.6, 8.7, low=900, fade=(0.1, 0.2)), -20),
    "bones": (lambda: seg(249811, 0.55, 2.2, low=120), -17),
    "wings": (lambda: mix(*[(seg(330963, 0.6, 1.25, pitch=0.6, high=3500, fade=(0.02, 0.4)), i * 0.62, g) for i, g in enumerate((0.8, 1, 0.75))]), -15),
    "ants": (lambda: loop(mix(*[(seg(235754, 0, pitch=p, low=700, high=9000, channels=2, fade=(0.15, 0.25)), at, g)
                                for p, at, g in zip(np.tile([0.55, 0.8, 0.65, 0.95, 0.5, 0.72], 6), np.arange(36) * 0.33, np.tile([1, .6, .8, .5, .9, .7], 6))]), 1.2), -27),
    "purr": (lambda: seg(401825, 0.2, 3.7, fade=(0.2, 0.6)), -19),
    "cat": (lambda: seg(418153, 2.1, 4.3, low=150, fade=(0.02, 0.3)), -18),
    # --- люди
    "applause": (lambda: seg(393571, 1.4, 5.9, channels=2, fade=(0.05, 2.2)), -19),
    "market": (lambda: loop(seg(244947, 0.2, 16.4, channels=2, low=90), 1.5), -29),
    "knock": (lambda: seg(389798, 0, 0.87), -14),
    "steps": (lambda: steps(118985, 1.0, 4.0), -22),
    "carriage": (lambda: seg(388391, 0.4, 4.9, low=80, fade=(0.3, 1.0)), -18),
    # --- речі
    "blade_draw": (lambda: seg(394338, 0, 1.8, low=200), -17),
    "glass": (lambda: seg(389793, 0.1, 0.75, low=150, fade=(0.001, 0.2)), -15),
    "chisel": (lambda: mix((seg(386117, 0, 0.74, low=150, fade=(0.001, 0.3)), 0, 1), (seg(386117, 0, 0.74, low=150, fade=(0.001, 0.3)), 0.42, 0.6)), -18),
    "pour": (lambda: seg(386439, 0.6, 3.6, low=150, fade=(0.05, 0.5)), -21),
    "splash": (lambda: seg(417752, 0.1, 2.5, low=70, fade=(0.005, 0.9)), -16),
    "wood": (lambda: mix((seg(389665, 0.44, 1.3, fade=(0.005, 0.3)), 0, 1), (seg(406278, 0, 0.35), 0.03, 0.5)), -14),
    "hit": (lambda: mix((seg(332668, 0.03, 0.5, fade=(0.002, 0.15)), 0, 0.8), (seg(389665, 0.5, 1.4, pitch=0.7, fade=(0.003, 0.4)), 0, 1)), -12),
    "swing": (lambda: seg(59992, 0, 0.41, low=180, fade=(0.02, 0.1)), -13),
    "horn": (lambda: mix((seg(373269, 0, 1.5, fade=(0.02, 0.35)), 0, 1), (seg(373261, 0, 1.3, fade=(0.03, 0.4)), 0.22, 0.7)), -14),
    "explosion": (lambda: seg(367622, 0, 4.0, fade=(0.001, 1.5)), -12),
    "rubble": (lambda: seg(132929, 2.2, 5.7, low=60, fade=(0.1, 1.0)), -16),
    "honk": (lambda: seg(68999, 0.26, 2.0, fade=(0.02, 0.5)), -13),
    # --- природа, крутиться по колу
    "night": (lambda: loop(seg(220281, 0.5, 25.5, channels=2, low=200), 2.0), -36),
    "campfire": (lambda: loop(mix((seg(418274, 0.4, 17.6, channels=2, low=250), 0, 1), (seg(363092, 2, 19.2, channels=2, low=90, high=1200), 0, 0.12)), 1.5), -30),
    "cave": (lambda: loop(seg(392668, 0.2, 19.4, channels=2, low=250), 1.5), -33),
    "cauldron": (lambda: loop(seg(415893, 1, 17, channels=2, low=90), 1.5), -29),
    "clock": (lambda: loop(seg(414469, 0.0, 12.0, channels=2, low=200), 0.05), -32),
    "wind": (lambda: loop(mix((seg(411846, 0.1, 10.0, channels=2, low=120, high=5000), 0, 1), (seg(113175, 0, 7.8, channels=2, low=60, high=1500, fade=(1.5, 1.5)), 1.1, 0.35)), 1.5), -27),
    # --- музика, CC BY 4.0
    "ball_theme": (lambda: tune("Devonshire Waltz Moderato", 8.0, 110), None),
    "love_theme": (lambda: tune("Reawakening", 2.0, 120), None),
    "queen_theme": (lambda: tune("Clash Defiant", 30.0, 105), None),
    "prank_theme": (lambda: tune("March of the Spoons", 4.0, 80), None),
}


def loudness(x):
    n = len(x) // 882
    r = np.sqrt((x[:n * 882].mean(1).reshape(n, 882) ** 2).mean(1)) + 1e-9
    return 20 * np.log10(np.sqrt((r[r >= np.quantile(r, 0.7)] ** 2).mean()))


def lufs(x):
    e = subprocess.run(["ffmpeg", "-v", "info", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-", "-af", "ebur128", "-f", "null", "-"],
                       input=x.astype("<f4").tobytes(), capture_output=True).stderr.decode()
    return float(e.rsplit("I:", 1)[1].split()[0])


for name, (make, level) in MADE.items():
    if only and name not in only:
        continue
    x = make()
    x = x * 10 ** (((-17.2 - lufs(x)) if level is None else level - loudness(x)) / 20)
    x *= min(1, 1.35 / np.abs(x).max())  # короткі клацання важливіші за рівень
    top = np.abs(x).max()
    if top > 0.84:  # м'яко притискаємо вершини, а не зрізаємо
        x = np.where(np.abs(x) > 0.6, np.sign(x) * (0.6 + 0.24 * np.tanh((np.abs(x) - 0.6) / 0.24)), x)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-", "-c:a", "libvorbis",
                    "-q:a", "3", "-map_metadata", "-1", "-fflags", "+bitexact", str(out / f"{name}.ogg")], input=(x * 32767).astype("<i2").tobytes(), check=True)
    print(f"{name:12} {len(x) / SR:6.1f} с  вершина {top:5.2f}  {(out / f'{name}.ogg').stat().st_size // 1024} КБ")
