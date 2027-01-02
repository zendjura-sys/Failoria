"""Generate an Android Gradle project from the SDL source fetched by desktop CMake."""
import argparse
from hashlib import file_digest, sha256
import json
import os
from pathlib import Path
import shutil
import sys
import tempfile
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
from manifest import read_game
from vep import build


def detect_sdk_cmake() -> str | None:
    sdk = os.environ.get("ANDROID_HOME") or os.environ.get("ANDROID_SDK_ROOT")
    if not sdk:
        return None
    cmake_dir = Path(sdk) / "cmake"
    if not cmake_dir.is_dir():
        return None
    versions = []
    for entry in cmake_dir.iterdir():
        if not entry.is_dir():
            continue
        parts = entry.name.split(".")
        try:
            nums = tuple(int(p) for p in parts[:3])
        except ValueError:
            continue
        if nums >= (3, 24, 0):
            versions.append((nums, entry.name))
    return sorted(versions)[-1][1] if versions else None


parser = argparse.ArgumentParser()
parser.add_argument("demo", choices=["demo_vn", "demo_arcade", "failoria"])
parser.add_argument("--sdl", type=Path, default=root / "build/_deps/sdl3-src")
parser.add_argument("--pack", action="store_true", help="Stage media in base.vep")
parser.add_argument("--launcher", type=Path, help="Thin client directory prepared by tools/content.py thin")
parser.add_argument("--cmake-version", default=None, help="Android SDK CMake version (auto-detected if >=3.24)")
parser.add_argument("--abi", action="append", choices=["arm64-v8a", "armeabi-v7a", "x86_64"],
                    help="Processor type to build, all of them by default")
args = parser.parse_args()
if args.launcher and (args.pack or args.demo != "failoria"):
    parser.error("--launcher is only for unpacked Failoria")
out = root / ("build-android-" + args.demo + ("-launcher" if args.launcher else "-packed" if args.pack else ""))
app = out / "app"
main = app / "src/main"
shutil.copytree(args.sdl / "android-project", out, dirs_exist_ok=True)
gradle = app / "build.gradle"
# Stable store identity, independent of engine branding.
package = "studio.gcdev.failoria" if args.demo == "failoria" else "studio.gcdev.valkyrie." + args.demo
# 64-bit ARM (Snapdragon, Helio, Dimensity, Exynos, Unisoc, Kirin, Tensor), 32-bit ARM of older and
# cheap phones, and x86_64 of Chromebooks. The store sends each device only its own part.
ABIS = args.abi or ["arm64-v8a", "armeabi-v7a", "x86_64"]
cmake_ver = args.cmake_version or detect_sdk_cmake()
gradle_text = (
    gradle.read_text(encoding="utf8")
    .replace("defaultConfig {", 'defaultConfig {\n        applicationId "' + package + '"')
    .replace("minSdkVersion 21", "minSdkVersion 26")
    .replace("android-21", "android-26")
    .replace(
        '"-DANDROID_STL=c++_static"',
        '"-DANDROID_STL=c++_static", "-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON"',
    )
    .replace("\n                abiFilters 'arm64-v8a'", "\n                abiFilters " + ", ".join(f"'{abi}'" for abi in ABIS))
    .replace(
        "buildTypes {",
        "packaging {\n        jniLibs {\n            useLegacyPackaging = false\n        }\n    }\n    buildTypes {",
    )
)
if cmake_ver:
    gradle_text = gradle_text.replace(
        "path 'jni/CMakeLists.txt'",
        f"path 'jni/CMakeLists.txt'\n                version '{cmake_ver}'",
    )
gradle.write_text(gradle_text, encoding="utf8")
if args.demo == "failoria":
    shutil.copyfile(root / "android/release.gradle", app / "release.gradle")
    with gradle.open("a", encoding="utf8") as script:
        script.write("\napply from: 'release.gradle'\n")
ns = "{http://schemas.android.com/apk/res/android}"
ET.register_namespace("android", ns[1:-1])
m = main / "AndroidManifest.xml"
tree = ET.parse(m)
manifest = tree.getroot()
for perm in list(manifest):
    if perm.tag == "uses-permission" or perm.get(ns + "name") == "android.hardware.camera":
        manifest.remove(perm)
project = args.launcher or (root / "build-failoria" if args.demo == "failoria" else root / "examples" / args.demo)
if args.launcher and not json.loads((project / "updates.json").read_text()).get("required"):
    parser.error("Expected a thin launcher")
strings = main / "res/values/strings.xml"
resources = ET.parse(strings)
resources.find("string[@name='app_name']").text = read_game(project)["name"]
resources.write(strings, encoding="utf-8", xml_declaration=True)
updates = args.demo == "failoria" and any((project / name).is_file() for name in ("updates.json", "portal.json"))
if updates:
    manifest.insert(0, ET.Element("uses-permission", {ns + "name": "android.permission.INTERNET"}))
if args.demo == "failoria":
    application = manifest.find("application")
    application.set(ns + "allowBackup", "false")
    application.set(ns + "usesCleartextTraffic", "false")
    # All supported devices (API 26+) understand adaptive icons.
    res = main / "res"
    icons = res / "drawable-xxxhdpi"
    icons.mkdir(exist_ok=True)
    for layer in ("background", "foreground"):
        shutil.copyfile(root.parent / "novel" / f"android-icon_{layer}.png", icons / f"failoria_{layer}.png")
    adaptive = res / "mipmap-anydpi-v26"
    adaptive.mkdir(exist_ok=True)
    (adaptive / "ic_launcher.xml").write_text(
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@drawable/failoria_background"/>\n'
        '    <foreground android:drawable="@drawable/failoria_foreground"/>\n'
        "</adaptive-icon>\n",
        encoding="utf8",
    )
    # Dark launch backdrop on API 26+ and shortEdges display cutout support on API 28+.
    values = res / "values"
    values.mkdir(exist_ok=True)
    (values / "styles.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        '    <style name="AppTheme" parent="android:Theme.NoTitleBar.Fullscreen">\n'
        '        <item name="android:windowBackground">@android:color/black</item>\n'
        '        <item name="android:windowFullscreen">true</item>\n'
        "    </style>\n"
        "</resources>\n",
        encoding="utf8",
    )
    values_v28 = res / "values-v28"
    values_v28.mkdir(exist_ok=True)
    (values_v28 / "styles.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        "<resources>\n"
        '    <style name="AppTheme" parent="android:Theme.NoTitleBar.Fullscreen">\n'
        '        <item name="android:windowBackground">@android:color/black</item>\n'
        '        <item name="android:windowFullscreen">true</item>\n'
        '        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>\n'
        "    </style>\n"
        "</resources>\n",
        encoding="utf8",
    )
activity = manifest.find("application/activity")
activity.set(ns + "name", "studio.gcdev.valkyrie.GameActivity")
shutil.copytree(root / "android/java", main / "java", dirs_exist_ok=True)
activity.set(ns + "screenOrientation", "sensorLandscape")
# No split screen, where a game would stand upright. Android also keeps the orientation that a game asks for.
activity.set(ns + "resizeableActivity", "false")
manifest.find("application").set(ns + "appCategory", "game")
activity.set(ns + "windowSoftInputMode", "adjustPan")
if args.demo == "failoria":
    # The page of the site has a button back to the game: failoria://open. It only brings the game to the front.
    link = ET.SubElement(activity, "intent-filter")
    ET.SubElement(link, "action", {ns + "name": "android.intent.action.VIEW"})
    for category in ("DEFAULT", "BROWSABLE"):
        ET.SubElement(link, "category", {ns + "name": f"android.intent.category.{category}"})
    ET.SubElement(link, "data", {ns + "scheme": "failoria", ns + "host": "open"})
tree.write(m, encoding="utf-8", xml_declaration=True)
deps_prefix = (root / "build-android-deps").resolve().as_posix()
(app / "jni/CMakeLists.txt").write_text(
    f"""cmake_minimum_required(VERSION 3.24)
project(ValkyrieAndroid LANGUAGES C CXX)
# A debug package is played too: without optimisation the decoders are several times slower.
set(CMAKE_C_FLAGS_DEBUG "-O2 -g")
set(CMAKE_CXX_FLAGS_DEBUG "-O2 -g")
set(VALKYRIE_UPDATES {"ON" if updates else "OFF"} CACHE BOOL "" FORCE)
if(EXISTS "{deps_prefix}/${{ANDROID_ABI}}")
  set(VALKYRIE_ANDROID_DEPS "{deps_prefix}/${{ANDROID_ABI}}" CACHE PATH "" FORCE)
endif()
add_subdirectory("${{CMAKE_CURRENT_SOURCE_DIR}}/../../.." Valkyrie)
""",
    encoding="utf8",
)
assets = main / "assets"
if args.pack:
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        packed = Path(tmp) / "game"
        build(project, packed)
        shutil.copytree(packed, assets / "game", dirs_exist_ok=True)
        index = sorted(p.relative_to(packed).as_posix() for p in packed.rglob("*") if p.is_file())
else:
    # Only the active entry point belongs in a new Android package.
    obsolete = {"valkyrie.json", "asgard.json"} if (project / "game.veg").is_file() else set()
    for filename in ("game.veg", "valkyrie.json", "asgard.json", "portal.json", "updates.json", "updates-ca.pem", "content.json"):
        if filename in obsolete or not (project / filename).exists():
            (assets / "game" / filename).unlink(missing_ok=True)
    shutil.copytree(
        project,
        assets / "game",
        dirs_exist_ok=True,
        ignore=lambda folder, names: obsolete if Path(folder) == project else set(),
    )
    index = sorted(
        p.relative_to(project).as_posix()
        for p in project.rglob("*")
        if p.is_file() and p.relative_to(project).as_posix() not in obsolete
    )
(assets / "index.json").write_text(json.dumps(index))
# The game compares this with its own copy and unpacks the package only when it has changed.
contents = sha256()
for name in index:
    with (assets / "game" / name).open("rb") as stream:
        contents.update(name.encode() + b"\0" + file_digest(stream, "sha256").digest())
(assets / "stamp.txt").write_text(contents.hexdigest())
print(out)
