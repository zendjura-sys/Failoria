"""Port the opening until name input. Run native/tools/prepare.py first."""
import argparse
from pathlib import Path
import json
import shutil

parser = argparse.ArgumentParser()
parser.add_argument("--lang", choices=["uk", "ru", "en"], default="uk")
args = parser.parse_args()
lang = ["uk", "ru", "en"].index(args.lang)
root = Path(__file__).resolve().parents[1]
assets = root.parent / "native/assets"
pack = json.loads((assets / "game.json").read_text(encoding="utf8"))
if pack["game"] != "failoria" or pack["revision"] != 1:
    raise ValueError("Review migration for this game revision")
target = root / "build-prologue" / args.lang
target.mkdir(parents=True, exist_ok=True)
for filename in ("hall.jpg","elia.png","ShoreText.ttf","ShoreText-OFL.txt"):
    shutil.copy(assets / filename, target / filename)


def write(name, value):
    (target / name).write_text(json.dumps(value, ensure_ascii=False, indent=2),encoding="utf8")


nodes = {}
pending = [pack["start"]]
while pending:
    key = pending.pop()
    if key in nodes:
        continue
    source = pack["nodes"][key]
    if source.get("action") == "name":
        nodes[key] = {"op":"say","speaker":"Failoria","text":["Кінець уривка","Конец отрывка","End of excerpt"][lang]}
        continue
    if "action" in source:
        raise ValueError(f"Unmapped action {key}")
    say = {"op":"say", "speaker":source.get("speaker",["","",""])[lang], "text":source["text"][lang]}
    if "choices" in source:
        options = [{"text":o["text"][lang],"to":o["to"]} for o in source["choices"]]
        say["next"]=key+"-choice"
        nodes[say["next"]]={"op":"choice","options":options}
        pending.extend(o["to"] for o in options)
    elif "next" in source:
        say["next"]=source["next"]
        pending.append(say["next"])
    if key=="69":
        nodes[key]={"op":"show","id":"elia","x":351,"y":55,"frames":28,"next":"69-say"}
        key="69-say"
    nodes[key]=say

write("game.veg",{"format":"Valkyrie Engine Game","name":"Failoria","version":1,"saveId":"prologue-"+args.lang,"revision":1,
                "scene":"scene.json","story":"story.json","font":"ShoreText.ttf"})
write("scene.json",{"images":{"hall":"hall.jpg","elia":"elia.png"},"backgrounds":{"hall":"hall"},
               "background":"hall","entities":[{"id":"elia","x":450,"y":85,
               "sprite":{"w":578,"h":632,"asset":"elia","visible":False}}]})
write("story.json",{"start":pack["start"],"nodes":nodes})
print(target, len(nodes))
