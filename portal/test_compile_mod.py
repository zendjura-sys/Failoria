import io
import base64
from pathlib import Path
from PIL import Image, UnidentifiedImageError
import json
import unittest
import zipfile

from compile_mod import EFFECTS, SCENES, TooLarge, compile_mod
from modkit import ModError


def compile_graph(script, files=None):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w') as archive:
        archive.writestr('mod.json', json.dumps(dict(
            id='test-mod', name='Example', version=1, game='wrong-system',
            format=1, about='Example', plot='Evening', scenarios='Evening')))
        archive.writestr('story/main.txt', 'label start\n' + script)
        for path, raw in (files or {}).items():
            archive.writestr(path, raw)
    return json.loads(compile_mod(data.getvalue()))['story']


def compile_story(script):
    return compile_graph(script)['nodes']


class TestMedia(unittest.TestCase):
    def test_assets(self):
        for table, command, field in [(SCENES, 'scene', 'scene'), (EFFECTS, 'sound', 'effect')]:
            for key in table.values():
                with self.subTest(key=key):
                    nodes = compile_story(f'{command} {key}\n> Hello\n> Goodbye\nend')
                    self.assertEqual(nodes[0][field], key)
                    self.assertNotIn(field, nodes[1])

    def test_choice(self):
        nodes = compile_story('scene black\nsound bell\nchoice Go?\n* Yes -> go\nlabel go\n> Hello\nend')
        self.assertEqual(nodes[0]['scene'], 'black')
        self.assertEqual(nodes[0]['effect'], 'bell')
        self.assertEqual(nodes[0]['choices'][0]['target'], 2)

    def test_unsupported(self):
        for command in ['scene missing', 'sound ../bell', 'sound stop', 'music bell',
                        'sound bell\nsound door', 'scene pier\nscene black']:
            with self.subTest(command=command), self.assertRaises((ValueError, ModError)):
                compile_story(command + '\n> Hello\nend')

    def test_custom(self):
        bg = io.BytesIO()
        Image.new('RGB', (32, 20), 'blue').save(bg, 'PNG')
        tap = Path(__file__).resolve().parents[1] / 'novel/game/audio/wood.ogg'
        files = {'images/coast.png': bg.getvalue(), 'audio/tap.ogg': tap.read_bytes()}
        graph = compile_graph('scene coast\nsound tap\n> Hello\nend', files)
        self.assertEqual(graph['nodes'][0]['scene'], 'images/coast.png')
        self.assertEqual(graph['nodes'][0]['effect'], 'audio/tap.ogg')
        self.assertTrue(graph['media']['audio/tap.ogg'].startswith('pcm:'))
        image = graph['media']['images/coast.png'].removeprefix('webp:')
        with Image.open(io.BytesIO(base64.urlsafe_b64decode(image + '=='))) as frame:
            self.assertEqual(frame.size, (32, 18))

    def test_invalid_media(self):
        for op, name in [('scene', 'images/x.webp'), ('sound', 'audio/x.ogg'),
                         ('scene', 'images/../x.png'), ('scene', 'images/x.exe')]:
            with self.subTest(name=name), self.assertRaises((ValueError, ModError, UnidentifiedImageError)):
                compile_graph(f'{op} x\n> Hello\nend', {name: b'bad'})

    def test_limit(self):
        with self.assertRaises(TooLarge):
            compile_graph('scene coast\n> Hello\nend', {'images/coast.png': bytes(524288)})
