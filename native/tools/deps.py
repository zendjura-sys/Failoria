from pathlib import Path
import hashlib,tarfile,urllib.request

dest=Path(__file__).resolve().parents[1]/'vendor'
dest.mkdir(exist_ok=True)
stb='https://raw.githubusercontent.com/nothings/stb/f58f558c120e9b32c217290b80bad1a0729fbb2c/'
for name,url,expected in [
 ('SDL3.tar.gz','https://www.libsdl.org/release/SDL3-3.2.10.tar.gz','f87be7b4dec66db4098e9c167b2aa34e2ca10aeb5443bdde95ae03185ed513e0'),
 ('json.hpp','https://raw.githubusercontent.com/nlohmann/json/v3.12.0/single_include/nlohmann/json.hpp','aaf127c04cb31c406e5b04a63f1ae89369fccde6d8fa7cdda1ed4f32dfc5de63'),
 ('stb_image.h',stb+'stb_image.h','594c2fe35d49488b4382dbfaec8f98366defca819d916ac95becf3e75f4200b3'),
 ('stb_truetype.h',stb+'stb_truetype.h','ecd30b05e0dd4fea3a13c26810dd9e1992dc379049482c393d5a19e6b5090aab')]:
    target=dest/name
    if not target.exists():
        urllib.request.urlretrieve(url,target)
    if hashlib.sha256(target.read_bytes()).hexdigest()!=expected:
        raise ValueError(name)
if not (dest/'SDL3-3.2.10').exists():
    with tarfile.open(dest/'SDL3.tar.gz') as archive:
        archive.extractall(dest,filter='data')
