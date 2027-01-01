"""Verify a signed Failoria Android APK or AAB for 16 KiB alignment, signature, and metadata."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import zipfile


def find_sdk() -> Path:
    for var in ("ANDROID_HOME", "ANDROID_SDK_ROOT"):
        val = os.environ.get(var)
        if val and Path(val).is_dir():
            return Path(val)
    default = Path("/opt/android-sdk")
    if default.is_dir():
        return default
    raise SystemExit("ANDROID_HOME not found")


def latest_tool(root: Path, sub: str, name: str) -> Path:
    base = root / sub
    if base.is_dir():
        for entry in sorted(base.iterdir(), reverse=True):
            candidate = entry / name
            if candidate.is_file():
                return candidate
    found = shutil.which(name)
    if found:
        return Path(found)
    raise SystemExit(f"Tool not found: {name}")


def find_readelf(sdk: Path) -> Path:
    ndk_root = sdk / "ndk"
    if ndk_root.is_dir():
        for entry in sorted(ndk_root.iterdir(), reverse=True):
            candidate = entry / "toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf"
            if candidate.is_file():
                return candidate
    found = shutil.which("llvm-readelf") or shutil.which("readelf")
    if found:
        return Path(found)
    raise SystemExit("llvm-readelf/readelf not found")


def verify_elf_16k(archive: Path, readelf: Path) -> list[str]:
    checked = []
    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(archive) as zf:
            so_entries = [name for name in zf.namelist() if name.endswith(".so")]
            if not so_entries:
                raise SystemExit(f"No native .so libraries found in {archive}")
            for name in sorted(so_entries):
                if "/armeabi-v7a/" in name:
                    continue  # 16 KiB pages exist only on 64-bit devices.
                info = zf.getinfo(name)
                if archive.suffix == ".apk" and info.compress_type != zipfile.ZIP_STORED:
                    raise SystemExit(f"{name} is compressed in APK; must be stored uncompressed for 16 KiB")
                out = Path(tmp) / name.replace("/", "_")
                out.write_bytes(zf.read(name))
                proc = subprocess.run([str(readelf), "-l", str(out)], capture_output=True, text=True, check=True)
                loads = [line.strip() for line in proc.stdout.splitlines() if "LOAD" in line]
                if not loads:
                    raise SystemExit(f"No LOAD segments in {name}")
                for line in loads:
                    if not line.endswith("0x4000") and " 0x4000" not in line and " 0x10000" not in line:
                        raise SystemExit(f"Non-16KiB LOAD alignment in {name}: {line}")
                checked.append(f"{name} ({len(loads)} LOAD segments @ 16 KiB)")
    return checked


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifact", type=Path, help="Path to signed .apk or .aab")
    args = parser.parse_args()
    artifact = args.artifact.resolve()
    if not artifact.is_file() or artifact.suffix not in (".apk", ".aab"):
        raise SystemExit("Pass an existing .apk or .aab file")

    sdk = find_sdk()
    readelf = find_readelf(sdk)

    if artifact.suffix == ".apk":
        apksigner = latest_tool(sdk, "build-tools", "apksigner")
        zipalign = latest_tool(sdk, "build-tools", "zipalign")
        subprocess.run([str(apksigner), "verify", "--verbose", "--print-certs", str(artifact)], check=True)
        subprocess.run([str(zipalign), "-c", "-P", "16", "4", str(artifact)], check=True)
    else:
        subprocess.run(["jarsigner", "-verify", "-certs", str(artifact)], check=True)

    checked = verify_elf_16k(artifact, readelf)
    sha256 = hashlib.sha256(artifact.read_bytes()).hexdigest()
    size_mb = artifact.stat().st_size / 1048576.0
    print(f"OK: {artifact.name} ({size_mb:.2f} MiB)")
    print(f"SHA-256: {sha256}")
    for row in checked:
        print(f"  ELF 16KiB OK: {row}")


if __name__ == "__main__":
    main()
