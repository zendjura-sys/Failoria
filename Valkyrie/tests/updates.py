"""Local HTTPS integration. Test keys, certificates and SDL saves are disposable."""
import functools
import hashlib
import http.server
import json
import os
from pathlib import Path
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time

if not sys.platform.startswith("linux"):
    raise SystemExit("This test uses Linux XDG profile isolation")

root = Path(__file__).resolve().parents[1]
binary = Path(sys.argv[1]).resolve()
project = Path(sys.argv[2]).resolve()


def openssl(*args):
    subprocess.run(["openssl", *args], stderr=subprocess.PIPE, check=True)


def check(tmp):
    game, changes, site = (tmp/name for name in ("game", "changes", "site"))
    if "--packed" in sys.argv[3:]:
        subprocess.run([sys.executable, root/"tools/vep.py", project, game], check=True)
    else:
        shutil.copytree(project, game)
    env = dict(os.environ, SDL_VIDEO_DRIVER="dummy", SDL_AUDIO_DRIVER="dummy",
               XDG_DATA_HOME=str(tmp/"home"), NO_PROXY="localhost,127.0.0.1")
    key = tmp/"test.pem"
    openssl("genpkey", "-algorithm", "ED25519", "-out", key)
    tls = tmp/"tls.pem"
    ca = game/"updates-ca.pem"
    openssl("req", "-x509", "-nodes", "-newkey", "rsa:2048", "-days", "1",
            "-keyout", tls, "-out", ca, "-subj", "/CN=localhost",
            "-addext", "subjectAltName=IP:127.0.0.1")
    requests = []
    throttle_event = threading.Event()
    throttle_started = threading.Event()

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

        def do_GET(self):
            requests.append(self.path)
            if throttle_event.is_set() and self.path.startswith("/objects/"):
                target = site / self.path.lstrip("/")
                data = target.read_bytes()
                self.send_response(200)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                half = max(1, min(64, len(data) // 2))
                self.wfile.write(data[:half])
                self.wfile.flush()
                throttle_started.set()
                for _ in range(40):
                    if not throttle_event.is_set():
                        break
                    time.sleep(0.05)
                try:
                    self.wfile.write(data[half:])
                    self.wfile.flush()
                except OSError:
                    pass
                return
            super().do_GET()

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=site))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(ca, tls)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def release(version, *options, extra_settings=None):
        data = subprocess.check_output([sys.executable, root/"tools/assets.py", game, changes,
                                        site, key, "--revision", str(version), *options])
        url = f"https://127.0.0.1:{server.server_port}"
        cfg = dict(url=url, publicKey=json.loads(data)["publicKey"])
        if extra_settings:
            cfg.update(extra_settings)
        (game/"updates.json").write_text(json.dumps(cfg))

    def launch(revision, message=""):
        requests.clear()
        log = tmp/"game.log"
        with log.open("wb") as stream:
            proc = subprocess.Popen([binary, "--project", game], env=env, stdout=stream, stderr=stream)
            try:
                until = time.monotonic()+12
                while time.monotonic()<until and proc.poll() is None:
                    if "Asset revision" in log.read_text(errors="replace"):
                        break
                    time.sleep(.04)
                time.sleep(.15)
                result = log.read_text(errors="replace")
                assert proc.poll() is None and f"Asset revision {revision}\n" in result and message in result, result
            finally:
                if proc.poll() is None:
                    proc.terminate()
                    proc.wait(timeout=10)
        print("OK", revision, message, flush=True)

    image = changes/"images/cover.jpg"
    image.parent.mkdir(parents=True)
    shutil.copyfile(project/"images/bg hall.jpg", image)
    audio = changes/"audio/chime.ogg"
    audio.parent.mkdir()
    shutil.copyfile(project/"audio/bell.ogg",audio)
    release(1)
    manifest = site/"manifest.bin"
    previous = manifest.read_bytes()
    launch(1)
    entry = game/"game.veg"
    original = entry.read_bytes()
    entry.write_text(json.dumps(json.loads(original) | {"dlc": ["bonus.vea"]}))
    (game/"bonus.vea").write_text(json.dumps(dict(format="Valkyrie DLC", version=1,
        game="failoria", id="bonus", package="bonus.vep")))
    (game/"bonus.vep").write_bytes(b"bad")
    launch(1, "Skipping DLC bonus.vea")
    entry.write_bytes(original)
    assert requests == ["/manifest.bin"], requests
    manifest.write_bytes(b"!"*64+previous[64:])
    launch(1, "Invalid asset signature")
    # A valid signature does not authorize code delivery.
    document = json.loads(previous[64:])
    document["revision"] = 2
    document["files"][0]["path"] = "game.lua"
    body = json.dumps(document).encode()
    message = tmp/"unsafe.bin"
    message.write_bytes(body)
    signature = subprocess.check_output(["openssl","pkeyutl","-sign","-rawin",
                                         "-inkey",key,"-in",message])
    manifest.write_bytes(signature+body)
    launch(1, "Invalid resource entry")
    assert requests == ["/manifest.bin"]
    image.write_bytes(b"bad image")
    release(2)
    launch(1, "invalid image")
    shutil.copyfile(project/"images/bg meadow.jpg", image)
    release(3)
    blob = site/"objects"/hashlib.sha256(image.read_bytes()).hexdigest()
    blob.write_bytes(b"truncated")
    launch(1, "Corrupt download")
    release(3)
    # Simulate an unwritable destination for the pending asset.
    directory = next((tmp/"home").rglob("update.lock")).parent
    abandoned = directory/("0"*64+".partial")
    abandoned.write_bytes(b"incomplete")
    unrelated = directory/"other.partial"
    unrelated.write_bytes(b"keep")
    blocked = directory/(blob.name+".partial")
    blocked.mkdir()
    (blocked/"keep").touch()
    launch(1, "Asset write failed")
    assert not abandoned.exists() and unrelated.read_bytes() == b"keep"
    (blocked/"keep").unlink()
    blocked.rmdir()
    launch(3)
    manifest.write_bytes(previous)
    launch(3)
    if "--packed" in sys.argv[3:]:
        # Compare identical inputs. A damaged download must preserve revision 3.
        release(4)
        loose = json.loads(manifest.read_bytes()[64:])["files"]
        release(4, "--bundle")
        package, = json.loads(manifest.read_bytes()[64:])["files"]
        print("Individual bytes", sum(f["size"] for f in loose), "VEP bytes", package["size"])
        obj = site/"objects"/package["sha256"]
        obj.write_bytes(b"short")
        launch(3, "Corrupt download")
        assert not (directory/(obj.name+".partial")).exists()
        image.write_bytes(b"invalid")
        release(4, "--bundle")
        launch(3, "invalid image")
        shutil.copyfile(project/"images/bg meadow.jpg", image)
        # Insufficient disk space must reject update and keep installed revision 3.
        release(4, "--bundle", extra_settings={"reserveBytes": 1 << 60})
        launch(3, "Insufficient space")
        assert not (directory/(obj.name+".partial")).exists()
        # Manual cancel mid-download must abort transfer, delete .partial, and keep revision 3 intact.
        release(4, "--bundle")
        throttle_started.clear()
        throttle_event.set()
        cancel_log = tmp/"cancel.log"
        with cancel_log.open("wb") as stream:
            proc = subprocess.Popen([binary, "--project", game], env=env, stdout=stream, stderr=stream)
            try:
                assert throttle_started.wait(timeout=8), cancel_log.read_text(errors="replace")
                time.sleep(0.1)
                proc.terminate()
                proc.wait(timeout=10)
            finally:
                throttle_event.clear()
                if proc.poll() is None:
                    proc.kill()
                    proc.wait(timeout=5)
        assert not (directory/(obj.name+".partial")).exists(), "partial left after manual cancel"
        assert not (directory/obj.name).exists(), "incomplete object committed after manual cancel"
        print("OK 3 manual cancel mid-download", flush=True)
        launch(4)
        assert requests == ["/manifest.bin", "/objects/"+obj.name], requests
        launch(4)
        assert requests == ["/manifest.bin"], requests
    server.shutdown()
    server.server_close()
    if "--packed" in sys.argv[3:]:
        launch(4, "Keeping installed")
        (directory/obj.name).write_bytes(b"broken")
        launch(3, "Skipping invalid cache")
        return
    launch(3, "Keeping installed")
    cached = next((tmp/"home").rglob(blob.name))
    cached.write_bytes(b"broken")
    launch(1, "Skipping invalid cache")


with tempfile.TemporaryDirectory() as folder:
    check(Path(folder))
