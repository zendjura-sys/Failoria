"""Синтезує чотири звуки (решту складає sound_pack.py, джерела — docs/licenses.md): python3 sound.py <тека audio>. Потрібні numpy і ffmpeg."""
import pathlib
import subprocess
import sys

import numpy as np

SR = 44100
rng = np.random.default_rng(12)
out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)


def save(name, data, peak):
    data = np.asarray(data, float)
    if data.ndim == 1:
        data = np.stack([data, data], 1)
    pcm = (data / np.abs(data).max() * peak * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(SR), "-ac", "2", "-i", "-",
                    "-c:a", "libvorbis", "-q:a", "3", "-map_metadata", "-1", "-fflags", "+bitexact", str(out / f"{name}.ogg")], input=pcm, check=True)


def noise(seconds, low, high):
    """Шум у смузі частот; через FFT початок і кінець збігаються, тож він крутиться без стику."""
    n = int(seconds * SR)
    spectrum = np.fft.rfft(rng.normal(size=n))
    f = np.fft.rfftfreq(n, 1 / SR)
    spectrum *= 1 / (1 + (low / np.maximum(f, 1)) ** 4) / (1 + (f / high) ** 4) / np.sqrt(np.maximum(f, 20))
    x = np.fft.irfft(spectrum, n)
    return x / np.abs(x).max()


def wave(seconds, cycles, phase=0.0):
    return 0.5 + 0.5 * np.sin(np.linspace(0, 2 * np.pi * cycles, int(seconds * SR), endpoint=False) + phase)


def tone(freq, seconds, decay, partials=((1, 1), (2, 0.35), (3, 0.12), (4.02, 0.05))):
    t = np.arange(int(seconds * SR)) / SR
    x = sum(a * np.sin(2 * np.pi * freq * k * t) * np.exp(-t * decay * (0.7 + 0.3 * k)) for k, a in partials)
    return x * np.minimum(1, t / 0.006)


note = lambda midi: 440 * 2 ** ((midi - 69) / 12)


swell = wave(24, 3) ** 2
save("surf", np.stack([noise(24, 90, 900) * (0.25 + swell) + noise(24, 900, 5000) * 0.35 * np.roll(swell, SR) ** 2,
                       noise(24, 90, 900) * (0.25 + np.roll(swell, SR // 3)) + noise(24, 900, 5000) * 0.35 * np.roll(swell, SR) ** 2], 1), 0.5)

bell = ((1, 1), (2.0, 0.6), (2.76, 0.5), (5.4, 0.25), (8.9, 0.1))
save("chime", tone(880, 2.2, 2.2, bell), 0.4)
save("bell", tone(392, 3, 1.3, ((1, 1), (2.04, 0.5), (2.71, 0.6), (5.2, 0.3), (5.31, 0.3))), 0.45)
glow = np.zeros(int(4 * SR))
for i, m in enumerate((62, 69, 74, 78, 81)):
    x = tone(note(m), 4 - 0.16 * i, 0.9)
    glow[int(0.16 * i * SR):][:len(x)] += x
save("name_glow", glow, 0.5)
