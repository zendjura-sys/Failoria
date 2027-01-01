"""Create an immutable asset snapshot. The private key stays outside the project."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import tempfile
import zlib

from manifest import read_game
from vep import read_index, write_archive


def publish(project, changes, output, revision, key, bundle=False, version=None):
    for directory in (project, changes, output):
        if key.resolve().is_relative_to(directory.resolve()):
            raise ValueError("Keep the signing key outside all game and publication folders")
    if not 0 < revision < 2**63 or not changes.is_dir():
        raise ValueError("Expected a positive revision and an asset folder")
    game = read_game(project)
    packed = set()
    for package in game.get("packages", []):
        archive = (project / package).resolve(strict=True)
        if not archive.is_relative_to(project.resolve()) or archive.suffix != ".vep":
            raise ValueError("Invalid package path")
        packed.update(row[0] for row in read_index(archive))
    files = []
    manifest = dict(format=1, game=game["canvas"], revision=revision, files=files,
                    base=sha256((project / "game.lua").read_bytes()).hexdigest())
    if version is not None:
        manifest["version"] = version
    total = 0
    objects = output / "objects"
    objects.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        stage = Path(tmp)
        entries = []
        for source in sorted(changes.rglob("*")):
            if source.is_symlink():
                raise ValueError(f"Link: {source}")
            if source.is_dir():
                continue
            path = source.relative_to(changes).as_posix()
            audio = path.startswith("audio/") and path.endswith(".ogg")
            image = path.startswith(("images/", "gui/")) and path.endswith((".jpg", ".png", ".webp"))
            if not (audio or image) or (path not in packed and not (project / path).is_file()) or "\\" in path or ":" in path:
                raise ValueError(f"Unsupported replacement: {path}")
            size = source.stat().st_size
            total += size
            if not 0 < size <= (32 if audio else 16) * 2**20 or total > 256 * 2**20 or len(files) >= 1024:
                raise ValueError(f"Asset limits exceeded: {path}")
            data = source.read_bytes()
            if bundle:
                if len(path.encode()) > 512 or ".." in path:
                    raise ValueError(f"Invalid package path: {path}")
                entries.append([path, len(data), zlib.crc32(data)])
                with (stage/"payload").open("ab") as stream:
                    stream.write(data)
                continue
            digest = sha256(data).hexdigest()
            files.append(dict(path=path, size=len(data), sha256=digest))
            blob = stage / digest
            blob.write_bytes(data)
            blob.replace(objects / digest)
        if bundle:
            if not entries:
                raise ValueError("Cannot publish an empty package")
            archive = stage/"patch.vep"
            with (stage/"payload").open("rb") as stream:
                write_archive(archive, entries, stream)
            total = archive.stat().st_size
            if total > 256 * 2**20:
                raise ValueError("Package exceeds 256 MiB")
            checksum = sha256()
            with archive.open("rb") as stream:
                for chunk in iter(lambda: stream.read(65536), b""):
                    checksum.update(chunk)
            digest = checksum.hexdigest()
            archive.replace(objects/digest)
            manifest["format"] = 2
            files.append(dict(path="patch.vep", size=total, sha256=digest))
        body = json.dumps(manifest, separators=(",", ":")).encode()
        if len(body) + 64 > 256 * 1024:
            raise ValueError("Manifest too large")
        message = stage / "manifest.bin"
        message.write_bytes(body)
        signature = subprocess.check_output(["openssl", "pkeyutl", "-sign", "-rawin",
                                             "-inkey", key, "-in", message])
        pub = subprocess.check_output(["openssl", "pkey", "-in", key, "-pubout", "-outform", "DER"])
        if len(signature) != 64 or pub[:-32].hex() != "302a300506032b6570032100":
            raise ValueError("Expected an Ed25519 signing key")
        message.write_bytes(signature + body)
        message.replace(output / "manifest.bin")
        print(json.dumps(dict(publicKey=pub[-32:].hex(), revision=revision, bytes=total)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ("project", "changes", "output", "key"):
        parser.add_argument(arg, type=Path)
    parser.add_argument("--revision", required=True, type=int)
    parser.add_argument("--bundle", action="store_true", help="Publish one signed VEP snapshot")
    publish(**vars(parser.parse_args()))
