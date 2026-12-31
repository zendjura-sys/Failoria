"""Run in Unreal Editor 5 with Python Editor Script Plugin enabled."""
import json
from pathlib import Path


def convert(actors):
    entities = []
    ids = set()
    for actor in actors:
        name = actor.get_actor_label()
        center, extent = actor.get_actor_bounds(False)
        if not name.strip() or name in ids:
            raise ValueError(f"Use unique non-empty names: {name}")
        if not (0 < extent.y <= 4096 and 0 < extent.z <= 4096):
            raise ValueError(f"Invalid YZ bounds for {name}")
        ids.add(name)
        entities.append({"id": name, "x": 640 + center.y - extent.y,
                         "y": 360 - center.z - extent.z,
                         "sprite": {"w": extent.y * 2, "h": extent.z * 2, "color": "ffe0ac"}})
    if not 1 <= len(entities) <= 512:
        raise ValueError("Select 1 to 512 actors")
    return {"api": 1, "entities": entities}


if __name__ == "__main__":
    import unreal
    actors = unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_selected_level_actors()
    out = Path(unreal.Paths.project_saved_dir()) / "valkyrie-module.json"
    text = json.dumps(convert(actors), ensure_ascii=False, allow_nan=False, indent=2)
    with out.open("x", encoding="utf8") as f:
        f.write(text)
    unreal.log(str(out.resolve()))
