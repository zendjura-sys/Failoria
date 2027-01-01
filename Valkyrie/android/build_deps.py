"""Cross-compile static OpenSSL and libcurl for every Android processor type with 16 KiB page support."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import tarfile
import urllib.request

OPENSSL_VER = "3.4.1"
OPENSSL_URL = f"https://github.com/openssl/openssl/releases/download/openssl-{OPENSSL_VER}/openssl-{OPENSSL_VER}.tar.gz"
OPENSSL_SHA256 = "002a2d6b30b58bf4bea46c43bdd96365aaf8daa6c428782aa4feee06da197df3"

CURL_VER = "8.12.1"
CURL_URL = f"https://curl.se/download/curl-{CURL_VER}.tar.gz"
CURL_SHA256 = "7b40ea64947e0b440716a4d7f0b7aa56230a5341c8377d7b609649d4aea8dbcf"


ABIS = {"arm64-v8a": "android-arm64", "armeabi-v7a": "android-arm", "x86_64": "android-x86_64"}


def find_ndk() -> Path:
    for var in ("ANDROID_NDK_HOME", "ANDROID_NDK_ROOT", "NDK_HOME"):
        val = os.environ.get(var)
        if val and Path(val).is_dir():
            return Path(val)
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT") or "/opt/android-sdk"
    ndk_root = Path(sdk) / "ndk"
    if ndk_root.is_dir():
        versions = sorted(p for p in ndk_root.iterdir() if p.is_dir())
        if versions:
            return versions[-1]
    raise SystemExit("Android NDK not found. Set ANDROID_NDK_HOME or install ndk via sdkmanager.")


def download(url: str, dest: Path, expected_sha256: str) -> None:
    if dest.is_file():
        digest = hashlib.sha256(dest.read_bytes()).hexdigest()
        if digest == expected_sha256:
            return
        dest.unlink()
    print(f"Downloading {url} ...", flush=True)
    urllib.request.urlretrieve(url, dest)
    digest = hashlib.sha256(dest.read_bytes()).hexdigest()
    if digest != expected_sha256:
        dest.unlink(missing_ok=True)
        raise SystemExit(f"SHA-256 mismatch for {dest.name}: got {digest}, expected {expected_sha256}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--abi", action="append", choices=list(ABIS), help="All of them by default")
    parser.add_argument("--api", type=int, default=26)
    parser.add_argument("--jobs", type=int, default=os.cpu_count() or 4)
    args = parser.parse_args()
    for abi in args.abi or ABIS:
        build(abi, args)


def build(abi: str, args: argparse.Namespace) -> None:
    root = Path(__file__).resolve().parents[1]
    ndk = find_ndk()
    toolchain = ndk / "toolchains/llvm/prebuilt/linux-x86_64"
    if not toolchain.is_dir():
        raise SystemExit(f"NDK LLVM toolchain not found at {toolchain}")

    work = root / "build-android-deps/_work"
    prefix = (root / "build-android-deps" / abi).resolve()
    work.mkdir(parents=True, exist_ok=True)
    prefix.mkdir(parents=True, exist_ok=True)

    # 1. Build static OpenSSL (libcrypto.a + libssl.a)
    if not (prefix / "lib/libssl.a").is_file() or not (prefix / "lib/libcrypto.a").is_file():
        tar_path = work / f"openssl-{OPENSSL_VER}.tar.gz"
        download(OPENSSL_URL, tar_path, OPENSSL_SHA256)
        src = work / f"openssl-{OPENSSL_VER}"
        if src.exists():
            shutil.rmtree(src)
        with tarfile.open(tar_path) as tf:
            tf.extractall(work, filter="data")
        env = dict(os.environ)
        env["ANDROID_NDK_ROOT"] = str(ndk)
        env["PATH"] = str(toolchain / "bin") + os.pathsep + env.get("PATH", "")
        subprocess.run(
            [
                "perl",
                "./Configure",
                ABIS[abi],
                f"-D__ANDROID_API__={args.api}",
                "no-shared",
                "no-tests",
                "no-ui-console",
                "no-engine",
                f"--prefix={prefix}",
                f"--openssldir={prefix}/ssl",
            ],
            cwd=src,
            env=env,
            check=True,
        )
        subprocess.run(["make", f"-j{args.jobs}", "build_libs"], cwd=src, env=env, check=True)
        subprocess.run(["make", "install_dev"], cwd=src, env=env, check=True)
        print(f"OK: OpenSSL {OPENSSL_VER} installed to {prefix}", flush=True)

    # 2. Build static libcurl with OpenSSL + Android system CA path + CMake config
    if not (prefix / "lib/libcurl.a").is_file() or not (prefix / "lib/cmake/CURL/CURLConfig.cmake").is_file():
        tar_path = work / f"curl-{CURL_VER}.tar.gz"
        download(CURL_URL, tar_path, CURL_SHA256)
        src = work / f"curl-{CURL_VER}"
        out = work / f"curl-{CURL_VER}-build"
        if src.exists():
            shutil.rmtree(src)
        if out.exists():
            shutil.rmtree(out)
        with tarfile.open(tar_path) as tf:
            tf.extractall(work, filter="data")
        cmake_bin = shutil.which("cmake") or "cmake"
        subprocess.run(
            [
                cmake_bin,
                "-S", str(src),
                "-B", str(out),
                f"-DCMAKE_TOOLCHAIN_FILE={ndk}/build/cmake/android.toolchain.cmake",
                f"-DANDROID_ABI={abi}",
                f"-DANDROID_PLATFORM=android-{args.api}",
                "-DANDROID_STL=c++_static",
                "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON",
                "-DCMAKE_BUILD_TYPE=Release",
                f"-DCMAKE_INSTALL_PREFIX={prefix}",
                f"-DCMAKE_FIND_ROOT_PATH={prefix}",
                f"-DOPENSSL_ROOT_DIR={prefix}",
                "-DBUILD_SHARED_LIBS=OFF",
                "-DBUILD_CURL_EXE=OFF",
                "-DBUILD_TESTING=OFF",
                "-DCURL_USE_OPENSSL=ON",
                "-DCURL_USE_LIBPSL=OFF",
                "-DCURL_USE_LIBSSH2=OFF",
                "-DCURL_USE_LIBSSH=OFF",
                "-DUSE_LIBIDN2=OFF",
                "-DUSE_NGHTTP2=OFF",
                "-DCURL_BROTLI=OFF",
                "-DCURL_ZSTD=OFF",
                "-DHTTP_ONLY=ON",
                "-DCURL_CA_BUNDLE=none",
                "-DCURL_CA_PATH=/system/etc/security/cacerts",
            ],
            check=True,
        )
        subprocess.run([cmake_bin, "--build", str(out), f"-j{args.jobs}"], check=True)
        subprocess.run([cmake_bin, "--install", str(out)], check=True)
        print(f"OK: libcurl {CURL_VER} installed to {prefix}", flush=True)


if __name__ == "__main__":
    main()
