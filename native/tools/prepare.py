"""One-time bridge from the existing story sources to the data-only runtime."""
import json
import re
import shutil
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
novel = root.parent / "novel"
out = root / "assets"
out.mkdir(exist_ok=True)
for src in ["images/cover.jpg", "images/bg hall.jpg","images/elia.webp","gui/title/failoria.png",
            "fonts/ShoreTitle.ttf","fonts/ShoreText.ttf","fonts/ShoreText-OFL.txt","fonts/ShoreTitle-OFL.txt"]:
    shutil.copy(novel / "game" / src, out / Path(src).name.replace("bg ", ""))

lines = (novel / "story/01-prologue.txt").read_text(encoding="utf8").splitlines()
def words(i):
    result = lines[i - 1].split('"', 1)[1].rsplit('"', 1)[0].split("¦")
    if len(result) != 3:
        raise ValueError(f"Check translation at {i}")
    return result

nodes = {}
sequence = [67,69,70,72,73,74,75,77,80,82,83,85,87,88,89,90,91,92,*range(95,109),111,113,115,116,119,120,123,128,129,133,136,138]
for i, target in zip(sequence, sequence[1:]+[None]):
    if i in [123,133]:
        node = {"action":"name" if i==123 else "skills"}
    else:
        line = lines[i-1].strip()
        speaker = line.split(" ",1)[0]
        node = {"text":words(i)}
        if speaker in ["elia","goddess"]:
            node["speaker"] = ["Елія","Элия","Elia"]
        elif speaker=="soul":
            node["speaker"] = ["Ти","Ты","You"]
    if i in [80,111]:
        node["choices"] = [{"text":words(j),"to":str(j+1)} for j in ([81,84] if i==80 else [112,114])]
    elif target:
        node["next"]=str({83:87,113:119}.get(i,target))
    if i>=69:
        node["scene"]="throne"
    nodes[str(i)] = node

source = (novel / "story/02-skills.txt").read_text(encoding="utf8").split("}")[0]
skills = {key: {"rank":rank, "text":title.split("¦"), "info":desc.split("¦")}
          for key,rank,title,desc in re.findall(r'"(\w+)": \("(\w+)", _\("([^"]+)"\),\s*_\("([^"]+)"\)',source) if key!="oath"}
assert len(skills)==18
pack={"format":1,"game":"failoria","revision":1,"start":"67","nodes":nodes,"skills":skills}
pack["scenes"]={"throne":[{"asset":"elia","from":[690,387,0.97,0,0],"to":[640,371,1,1,0],"ms":470}]}
(out / "game.json").write_text(json.dumps(pack,ensure_ascii=False,indent=2),encoding="utf8")
subprocess.run([shutil.which("magick") or "convert",str(out/'elia.webp'),'-resize','660x',str(out/'elia.png')],check=True)
subprocess.run([shutil.which("magick") or "convert",str(out/'failoria.png'),'-resize','990x',str(out/'failoria.png')],check=True)
(out/'elia.webp').unlink()
shutil.copy(root/'assets-example.json',out/'arena.json')
for name in ("cover.jpg", "hall.jpg"):
    subprocess.run([shutil.which("magick") or "convert",str(out/name),"-resize","1280x720>","-quality","87",str(out/name)],check=True)
shutil.copy(root / 'vendor/SDL3-3.2.10/LICENSE.txt',out/'SDL-LICENSE.txt')
shutil.copy(root / 'THIRD-PARTY.txt',out)
