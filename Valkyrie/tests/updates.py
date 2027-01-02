"""Updates of the game over local HTTPS. Keys, certificates and saves are disposable."""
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
from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

if not sys.platform.startswith("linux"):
    raise SystemExit("This test uses Linux XDG profile isolation")
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "tools"))
import content

binary, project = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
CHIME = "audio/chime.ogg"


def sign(key, body, tmp):
    message = tmp / "body"
    message.write_bytes(body)
    return subprocess.check_output(["openssl", "pkeyutl", "-sign", "-rawin", "-inkey", key, "-in", message]) + body


def bench(tmp):
    subprocess.run(["openssl", "genpkey", "-algorithm", "ED25519", "-out", tmp / "test.pem"], check=True)
    key = tmp / "test.pem"
    source = tmp / "source"  # The game as its authors see it.
    shutil.copytree(project, source, copy_function=os.link)

    def write(path, data):
        target = source / path
        target.unlink(missing_ok=True)  # The copy shares its files with the real build.
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data if isinstance(data, bytes) else data.encode())

    content.describe(source, 100, "1.0.0")
    game = tmp / "game"  # The application as it lies on a phone.
    subprocess.run([sys.executable, root / "tools/vep.py", source, game], check=True, stdout=subprocess.DEVNULL)
    site, tls = tmp / "site", tmp / "tls.pem"
    subprocess.run(["openssl", "req", "-x509", "-nodes", "-newkey", "rsa:2048", "-days", "1", "-keyout", tls, "-out",
                    game / "updates-ca.pem", "-subj", "/CN=localhost", "-addext", "subjectAltName=IP:127.0.0.1"],
                   stderr=subprocess.DEVNULL, check=True)
    requests, slow = [], threading.Event()
    stop_after, flaky = [None], set()  # Objects to give before the network goes; names to lose once.

    class Handler(http.server.SimpleHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def do_GET(self):
            requests.append(self.path)
            name = self.path.rsplit("/", 1)[1]
            gone = stop_after[0] is not None and len(requests) > stop_after[0] and name != "manifest.bin"
            if gone:
                self.close_connection = True
                return
            if name in flaky:
                flaky.discard(name)
                self.send_error(503)
                return
            if slow.is_set() and self.path.startswith("/objects/"):
                data = (site / self.path.lstrip("/")).read_bytes()
                self.send_response(200)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data[:64])
                self.wfile.flush()
                time.sleep(3)
                self.close_connection = True
                return
            super().do_GET()

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Handler, directory=site))
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(game / "updates-ca.pem", tls)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    content.settings(source, key, f"https://127.0.0.1:{server.server_port}", "https://failoria.sbs/app")
    shutil.copyfile(source / "updates.json", game / "updates.json")
    manifest = site / "manifest.bin"
    env = dict(os.environ, SDL_VIDEO_DRIVER="dummy", SDL_AUDIO_DRIVER="dummy", XDG_DATA_HOME=str(tmp / "home"),
               NO_PROXY="localhost,127.0.0.1")

    def release(revision, version="1.0.1"):
        shutil.rmtree(site, ignore_errors=True)
        return content.publish(source, site, key, revision, version)

    def launch(revision, *words, wait="Content revision", stay=.3, folder=game, kill=False):
        requests.clear()
        log = tmp / "game.log"
        with log.open("wb") as stream:
            proc = subprocess.Popen([binary, "--project", folder], env=env, stdout=stream, stderr=stream)
            try:
                until = time.monotonic() + 120
                while time.monotonic() < until and proc.poll() is None and any(
                        word not in log.read_text(errors="replace") for word in (wait, *words)):
                    time.sleep(.04)
                time.sleep(stay)
                text = log.read_text(errors="replace")
                assert proc.poll() is None and wait in text, text
                if revision is not None:
                    assert f"Content revision {revision}\n" in text, text
                for word in words:
                    assert word in text, text
            finally:
                if proc.poll() is None:
                    proc.kill() if kill else proc.terminate()
                    proc.wait(timeout=10)
        print("OK", revision, *words, flush=True)
        return text

    def store():
        return next((tmp / "home").rglob("update.lock")).parent

    return SimpleNamespace(**locals())


def full(t):
    """An application with the whole game, and updates over it."""
    tmp, env, key, source, game, site, tls, requests, slow, manifest, write, release, launch, store = (
        t.tmp, t.env, t.key, t.source, t.game, t.site, t.tls, t.requests, t.slow, t.manifest, t.write, t.release, t.launch, t.store)
    # No site at all: the game starts from the application.
    launch(100, "Keeping installed content")
    # The same content as in the application: nothing to do.
    release(100)
    launch(100)
    assert requests == ["/manifest.bin"], requests

    # A new chapter: changed script, a new picture and a new sound that the application never had.
    script = (source / "game.lua").read_text(encoding="utf8")
    marker = "Valkyrie.log('chapter six')"
    write("game.lua", script + "\n" + marker)
    shutil.copyfile(source / CHIME, tmp / "chime")
    write("images/new place.jpg", (source / "images/bg hall.jpg").read_bytes()[:-2] + b"\xff\xd9")
    write(CHIME, (source / "audio/bell.ogg").read_bytes())
    release(200)
    launch(200, "chapter six")
    # Of hundreds of files only the script is new: the others are in the application under some name.
    assert len(requests) == 2, requests
    launch(200, "chapter six")
    assert requests == ["/manifest.bin"], requests
    good = manifest.read_bytes()

    # Somebody else's hand.
    manifest.write_bytes(b"!" * 64 + good[64:])
    launch(200, "Invalid content signature", "chapter six")
    body = json.loads(good[64:])
    for path in ("updates.json", "portal.json", "../game.lua", "lib/libevil.so", "/etc/passwd"):
        unsafe = body | dict(revision=900, files=body["files"] + [[path, 10, "0" * 64]])
        manifest.write_bytes(sign(key, json.dumps(unsafe).encode(), tmp))
        launch(200, "Invalid content entry")
        assert requests == ["/manifest.bin"], requests

    # Broken things never replace what works.
    write("images/new place.jpg", b"not a picture")
    release(300)
    launch(200, "invalid image", "chapter six")
    write("images/new place.jpg", (source / "images/bg meadow.jpg").read_bytes()[:-2] + b"\xff\xd9")
    write("game.lua", script + "\nlocal keep = update\nfunction update(dt) keep(dt) absent.field() end")
    release(300)
    launch(200, "absent", "chapter six")
    write("game.lua", script + "\nfunction (")
    release(300)
    launch(200, "Keeping installed content", "chapter six")
    write("game.lua", script + "\n" + marker.replace("six", "seven"))
    digest = hashlib.sha256((source / "game.lua").read_bytes()).hexdigest()
    release(300)
    (site / "objects" / digest).write_bytes(b"short")
    launch(200, "Corrupt download", "chapter six")
    assert not (store() / (digest + ".partial")).exists()
    config = json.loads((game / "updates.json").read_text())
    release(300)
    (game / "updates.json").write_text(json.dumps(config | dict(reserveBytes=1 << 60)))
    launch(200, "Insufficient space")
    (game / "updates.json").write_text(json.dumps(config))

    # Killed in the middle of a download: the rest is cleaned, the game is whole.
    slow.set()
    requests.clear()
    log = tmp / "killed.log"
    with log.open("wb") as stream:
        proc = subprocess.Popen([binary, "--project", game], env=env, stdout=stream, stderr=stream)
        until = time.monotonic() + 15
        while len(requests) < 2 and time.monotonic() < until:
            time.sleep(.02)
        time.sleep(.2)
        proc.kill()
        proc.wait()
    slow.clear()
    assert list(store().glob("*.partial")), log.read_text()
    shutil.move(site, tmp / "away")
    launch(200, "chapter six")
    assert not list(store().glob("*.partial"))
    shutil.move(tmp / "away", site)
    launch(300, "chapter seven")

    # A large update asks; without an answer nothing is taken.
    write("images/new place.jpg", (source / "images/bg hall.jpg").read_bytes())
    write("game.lua", script + "\n" + marker.replace("six", "eight"))
    release(400)
    (game / "updates.json").write_text(json.dumps(config | dict(silentBytes=1000)))
    launch(None, wait="Awaiting an answer")
    assert requests == ["/manifest.bin"], requests
    (game / "updates.json").write_text(json.dumps(config))
    # An update for a newer engine asks for a newer application and leaves the game as it was.
    newer = json.loads(manifest.read_bytes()[64:]) | dict(engine=99)
    manifest.write_bytes(sign(key, json.dumps(newer).encode(), tmp))
    launch(None, wait="Awaiting an answer")
    assert requests == ["/manifest.bin"], requests

    # Works in the proof, stops in the player's hands: the next start returns the previous version.
    write("game.lua", script + "\nlocal keep = update\nfunction update(dt) keep(dt) "
          "if Valkyrie.intro() and Valkyrie.stats().ticks > 3 then absent.field() end end")
    release(500)
    launch(500, "absent", wait="absent")
    launch(300, "Did not start", "chapter seven")
    launch(300, "chapter seven")
    assert requests == ["/manifest.bin"], "A bad version is not taken twice"
    # And a version that kills the program is left after two attempts.
    write("game.lua", script + "\n" + marker.replace("six", "nine"))
    release(600)
    launch(600, "chapter nine", "Sound: dummy", kill=True)
    launch(600, "chapter nine", "Sound: dummy", kill=True)
    launch(300, "Did not start", "chapter seven", stay=6)
    write("game.lua", script + "\n" + marker.replace("six", "ten"))
    release(700)
    for _ in range(3):  # A player who only looks in for a moment is not a failure.
        launch(700, "chapter ten")

    # Off line, and with a damaged file, the last whole version plays.
    shutil.rmtree(site)
    launch(700, "chapter ten")
    digest = hashlib.sha256((source / "game.lua").read_bytes()).hexdigest()
    (store() / digest).write_bytes(b"broken")
    launch(300, "Invalid cached object", "chapter seven")
    # A new application is newer than the old updates.
    newer = json.loads((game / "content.json").read_text()) | dict(revision=800)
    (game / "content.json").write_text(json.dumps(newer))
    text = launch(800, "Older than the application")
    assert "chapter" not in text
    launch(800)
    assert not [p for p in store().iterdir() if len(p.name) == 64], "Old files stay on the phone"


def thin(t):
    """An application without the game: everything comes at the first start."""
    script = (t.source / "game.lua").read_text(encoding="utf8")
    marker = "Valkyrie.log('chapter one')"
    t.write("game.lua", script + "\n" + marker)
    t.release(900)
    client = t.tmp / "client"
    content.thin(t.source, client)
    shutil.copyfile(t.game / "updates-ca.pem", client / "updates-ca.pem")
    assert sum(p.stat().st_size for p in client.rglob("*") if p.is_file()) < 12 << 20, "The client is not light"
    # It asks first, and takes nothing without an answer.
    t.launch(None, wait="Awaiting an answer", folder=client)
    assert t.requests == ["/manifest.bin"], t.requests
    own = json.loads((client / "updates.json").read_text())
    (client / "updates.json").write_text(json.dumps(own | dict(silentBytes=1 << 30)))

    def objects(folder):
        return {p.name for p in folder.iterdir() if len(p.name) == 64}

    # Switched off half way: the next start goes on, it does not begin again.
    own = {hashlib.sha256(p.read_bytes()).hexdigest() for p in client.rglob("*") if p.is_file()}
    everything = objects(t.site / "objects") - own
    t.stop_after[0] = len(everything) // 2
    t.launch(None, wait="Once more", folder=client, kill=True)
    have = objects(t.store())
    assert len(everything) // 3 < len(have) < len(everything), (len(have), len(everything))
    # No network in between: nothing is lost.
    shutil.move(t.site, t.tmp / "away")
    t.launch(None, wait="Keeping installed content", folder=client)
    assert have == objects(t.store()) and not list(t.store().glob("*.partial"))
    shutil.move(t.tmp / "away", t.site)
    # Some answers are lost on the way: only those files are asked for again.
    t.stop_after[0] = None
    lost = sorted(everything - have)[:3]
    t.flaky.update(lost)
    t.launch(900, "Once more", "chapter one", folder=client)
    asked = [r.rsplit("/", 1)[1] for r in t.requests if "/objects/" in r]
    assert not have & set(asked), "The same files again"
    assert sorted(name for name in asked if name in everything) == sorted([*(everything - have), *lost]), len(asked)
    assert not (t.store() / "pending").exists()

    # Off line it plays what it has, and an error in the only version does not lock the player out.
    shutil.move(t.site, t.tmp / "away")
    t.launch(900, "chapter one", folder=client)
    (t.store() / "rejected").write_text("900 1")
    t.launch(900, "chapter one", folder=client)
    shutil.move(t.tmp / "away", t.site)

    # A new chapter takes only what is new, and a broken one leaves the old game at every start.
    t.write("game.lua", script + "\n" + marker.replace("one", "two"))
    t.release(1000)
    t.launch(1000, "chapter two", folder=client)
    assert len(t.requests) == 2, t.requests
    t.write("images/new place.jpg", b"not a picture")
    t.release(1100)
    for _ in range(2):
        t.launch(1000, "invalid image", "chapter two", folder=client)


def play(story):
    with tempfile.TemporaryDirectory() as folder:
        t = bench(Path(folder))
        story(t)
        t.server.shutdown()
        t.server.server_close()


ONLY = {"full", "thin"} & set(sys.argv[3:])  # One of them alone, when a name is given.
# The stories have their own keys, sites and homes, so they run side by side.
with ThreadPoolExecutor() as pool:
    for done in [pool.submit(play, story) for story in (full, thin) if not ONLY or story.__name__ in ONLY]:
        done.result()
print("OK updates")
