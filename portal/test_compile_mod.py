import io
import json
import unittest
import zipfile

from compile_mod import EFFECTS, SCENES, compile_mod
from modkit import ModError


def compile_story(script):
    data = io.BytesIO()
    with zipfile.ZipFile(data, 'w') as archive:
        archive.writestr('mod.json', json.dumps(dict(
            id='test-mod', name='Example', version=1, game='wrong-system',
            format=1, about='Example', plot='Evening', scenarios='Evening')))
        archive.writestr('story/main.txt', 'label start\n' + script)
    return json.loads(compile_mod(data.getvalue()))['story']['nodes']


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
