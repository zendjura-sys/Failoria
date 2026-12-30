"""Verify the four routes of a generated prologue using the real binary."""
import json
from pathlib import Path
import subprocess
import sys

binary, folder = sys.argv[1], Path(sys.argv[2])
story = json.loads((folder / "story.json").read_text(encoding="utf8"))
for first in (1, 2):
    for second in (1, 2):
        key, frame = story["start"], 0
        events = []
        picks = [second, first]
        while frame < 200:
            node = story["nodes"][key]
            if node["op"] == "show":
                key = node["next"]
                continue
            if node["op"] == "choice":
                pick = picks.pop()
                events.append({"frame": frame+1, "choice": pick})
                key = node["options"][pick-1]["to"]
            elif "next" in node:
                events.append({"frame": frame+1, "press": True})
                key = node["next"]
            else:
                break
            frame += 1
        assert key=="123" and not picks
        replay = f"path-{first}{second}.json"
        (folder / replay).write_text(json.dumps(events))
        result = subprocess.check_output([binary, "--headless", str(folder), "--frames", str(frame+1), "--replay", replay])
        assert json.loads(result)["node"] == "123"
print(folder, "4 routes OK")
