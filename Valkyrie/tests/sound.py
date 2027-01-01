"""Music must not break up while the game is busy: record the output during a heavy start and look for holes."""
import array
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time

binary, project = (Path(p).resolve() for p in sys.argv[1:3])
with tempfile.TemporaryDirectory() as folder:
    raw = Path(folder) / 'sound.raw'
    env = dict(os.environ, SDL_VIDEO_DRIVER='dummy', SDL_AUDIO_DRIVER='disk', XDG_DATA_HOME=folder,
               SDL_AUDIO_DISK_OUTPUT_FILE=str(raw))
    # Keep every core busy, as on a weak phone.
    load = [subprocess.Popen([sys.executable, '-c', 'while True: pass']) for _ in range(os.cpu_count() * 2)]
    game = subprocess.Popen([binary, '--project', project], env=env, stderr=subprocess.DEVNULL)
    time.sleep(14)
    alive = game.poll() is None
    for process in [game, *load]:
        process.kill()
        process.wait()
    assert alive, 'The game stopped'
    samples = array.array('h', raw.read_bytes()[:raw.stat().st_size // 4 * 4])
    step = 480  # 5 ms of 48 kHz stereo
    loud = [max(map(abs, samples[i:i + step]), default=0) > 0 for i in range(0, len(samples), step)]
    assert any(loud), 'No music'
    first = loud.index(True)
    playing = loud[first:]
    holes = sum(1 for a, b in zip(playing, playing[1:]) if a and not b)
    print(f'OK sound: {len(playing) * 5 / 1000:.1f} s of music, {holes} holes')
    assert len(playing) > 1000 and not holes, 'The music breaks up'
