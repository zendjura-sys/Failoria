"""Stage the official SDL Android shell with an isolated debug application id."""
from pathlib import Path
import shutil

root = Path(__file__).resolve().parents[1]
sdl = root / "vendor/SDL3-3.2.10"
project = root / "build-android"
app = project / "app"
shutil.copytree(sdl / "android-project", project, dirs_exist_ok=True)
gradle = app / "build.gradle"
gradle.write_text(gradle.read_text().replace("defaultConfig {", 'defaultConfig {\n        applicationId "online.gamecon.failorialab"'))
main = app / "src/main"
manifest = main / "AndroidManifest.xml"
xml = manifest.read_text().replace('<activity android:name="SDLActivity"', '<activity android:name="org.libsdl.app.SDLActivity" android:screenOrientation="sensorLandscape"')
manifest.write_text("\n".join(line for line in xml.splitlines() if "android.permission.CAMERA" not in line and "android.permission.INTERNET" not in line and "android.hardware.camera" not in line))
strings = main / "res/values/strings.xml"
strings.write_text(strings.read_text().replace(">Game<", ">Failoria Lab<"))
shutil.copytree(root / "assets", main / "assets/assets", dirs_exist_ok=True)
jni = app / "jni"
(jni / "CMakeLists.txt").write_text(f"""cmake_minimum_required(VERSION 3.16)
project(FailoriaLab LANGUAGES C CXX)
set(ROOT "${{CMAKE_CURRENT_SOURCE_DIR}}/../../..")
add_subdirectory("${{ROOT}}/vendor/{sdl.name}" SDL)
add_library(main SHARED "${{ROOT}}/src/main.cpp")
target_compile_features(main PRIVATE cxx_std_17)
target_include_directories(main PRIVATE "${{ROOT}}/vendor")
target_link_libraries(main PRIVATE SDL3::SDL3)
""")
