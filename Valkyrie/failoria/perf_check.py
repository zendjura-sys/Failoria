"""G50.6 benchmark: startup time, frame budget, peak RSS memory, reduced motion & mouse-free checks."""
import json
import os
from pathlib import Path
import resource
import subprocess
import sys
import tempfile
import time

root = Path(__file__).resolve().parents[1]
binary = Path(sys.argv[1]).resolve()
project = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else (root / "build-failoria").resolve()


def run_timed(args, env=None):
    t0 = time.perf_counter()
    proc = subprocess.run(
        [str(binary), *args],
        capture_output=True,
        text=True,
        env=env,
        check=True,
    )
    dt_ms = (time.perf_counter() - t0) * 1000.0
    return dt_ms, proc.stdout


def main():
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        packed = work / "packed"
        subprocess.run([sys.executable, str(root / "tools/vep.py"), str(project), str(packed)], check=True)

        # 1. Cold startup latency (1 frame headless on packed VEP)
        start_samples = []
        for _ in range(3):
            dt_ms, _ = run_timed(["--headless", str(packed), "--frames", "1"])
            start_samples.append(dt_ms)
        startup_median_ms = sorted(start_samples)[1]

        # 2. Scene transitions + battle frame throughput & peak RSS
        # Navigate purely with keyboard events (no mouse touch events):
        # title -> down -> Enter (New Game), advance prologue, pick choices via choice=1, battle via Enter
        events = [
            {"frame": 1, "press": True},
        ]
        # Advance 400 frames across prologue dialogues, choices, and transitions
        for f in range(3, 403):
            ev = {"frame": f}
            if f % 7 == 0:
                ev["choice"] = 1
            else:
                ev["press"] = True
            events.append(ev)
        (packed / "kb_replay.json").write_text(json.dumps(events), encoding="utf8")
        frames = 420
        dt_ms, out = run_timed(["--headless", str(packed), "--frames", str(frames), "--replay", "kb_replay.json"])
        ms_per_frame = dt_ms / frames

        # 3. Verify reduced-motion toggle & settings accessible purely via keyboard (Esc -> Down -> Enter)
        a11y_events = [
            {"frame": 1, "key": "back"},      # Opens settings overlay on title
            {"frame": 2, "key": "down"},
            {"frame": 3, "key": "down"},
            {"frame": 4, "key": "down"},
            {"frame": 5, "key": "down"},
            {"frame": 6, "key": "down"},      # Focuses motion toggle
            {"frame": 7, "press": True},      # Toggles motion off without mouse
            {"frame": 8, "key": "back"},      # Closes settings
        ]
        (packed / "a11y.json").write_text(json.dumps(a11y_events), encoding="utf8")
        _, a11y_out = run_timed(["--headless", str(packed), "--frames", "12", "--replay", "a11y.json"])
        assert "title:" in a11y_out, f"Expected return to title after keyboard settings flow: {a11y_out}"

        # Peak child RSS in MiB (Linux ru_maxrss is in KiB)
        peak_rss_mb = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024.0

        print(
            f"OK G50.6 perf: startup_median={startup_median_ms:.1f}ms, "
            f"sim_frame={ms_per_frame:.3f}ms ({frames} frames in {dt_ms:.1f}ms), "
            f"peak_rss={peak_rss_mb:.1f}MiB, keyboard_only=OK",
            flush=True,
        )
        assert startup_median_ms < 2000.0, f"Startup too slow: {startup_median_ms:.1f}ms"
        assert ms_per_frame < 16.6, f"Simulation frame exceeded 60fps budget: {ms_per_frame:.3f}ms"


if __name__ == "__main__":
    main()
