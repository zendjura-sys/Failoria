"""Sign an already validated game.json using an external Ed25519 PEM key."""
from pathlib import Path
import subprocess
import argparse

parser = argparse.ArgumentParser()
parser.add_argument("story",type=Path)
parser.add_argument("key",type=Path)
parser.add_argument("output",type=Path)
args = parser.parse_args()
data = args.story.read_bytes()
if not 0 < len(data) <= 4194304-64:
    parser.error("Story size outside package limit")
signature = subprocess.check_output(["openssl","pkeyutl","-sign","-rawin","-inkey",str(args.key),"-in",str(args.story)])
if len(signature)!=64 or data!=args.story.read_bytes():
    parser.error("Unexpected signature length or modified input")
with args.output.open("xb") as f:
    f.write(signature+data)
