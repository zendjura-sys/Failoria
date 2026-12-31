"""Resolve a game directory with the same precedence as the native player."""
import json


def read_game(root):
    for name in ("game.veg", "valkyrie.json", "asgard.json"):
        path = root / name
        if not path.exists() and not path.is_symlink():
            continue
        if not path.resolve(strict=True).is_relative_to(root.resolve()):
            raise ValueError(f"{name}: outside project")
        game = json.loads(path.read_text(encoding="utf8"))
        if not isinstance(game, dict) or isinstance(game.get("version"), bool) or game.get("version") != 1:
            raise ValueError(f"{name}: expected version 1")
        if name == "game.veg" and game.get("format") != "Valkyrie Engine Game":
            raise ValueError(f"{name}: expected Valkyrie Engine Game")
        return game
    raise FileNotFoundError("Missing game.veg")
