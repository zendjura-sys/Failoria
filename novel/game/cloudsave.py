"""Portable quest checkpoints. Never unpickle downloaded Ren'Py saves."""
import json
import re
from urllib.parse import urlsplit

QUESTS = (
    "meadow", "fangs", "road", "livio", "chapter_one", "breakfast", "smithy", "luntatta",
    "chapter_two", "big_tail", "deeper", "darkness", "chapter_three", "mattress", "collapse",
    "bomber_hall", "chapter_four", "mushrooms", "lessons", "sale", "chapter_five", "purple_soup",
    "capital", "ants",
)
FLAGS = ("travel", "trousers", "modest", "garland", "promise", "dragon_spark", "rozuke", "straw")
NUMBERS = ("health", "xp", "coins", "chance")
TEXT = ("hero", "party", "panta_name", "soup", "goblin_way")
FIELDS = FLAGS + NUMBERS + TEXT + ("skills", "awakened", "offer", "bag", "worn", "trust")


def origin(value):
    value = value.strip().rstrip("/")
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.path or url.query or url.fragment:
        raise ValueError("Expected a bare HTTPS origin")
    return value


def snapshot(store, label):
    state = {key: getattr(store, key) for key in FIELDS}
    return json.dumps({"format": 1, "quest": QUESTS.index(label) + 1, "state": state}, ensure_ascii=False)


def valid(data, skills, items, friends):
    if not isinstance(data, dict) or data.get("format") != 1:
        return False
    q, state = data.get("quest"), data.get("state")
    if type(q) is not int or not 1 <= q <= len(QUESTS) or not isinstance(state, dict) or set(state) != set(FIELDS):
        return False
    if not all(type(state[k]) is bool for k in FLAGS):
        return False
    if not all(type(state[k]) is int and 0 <= state[k] <= 10**12 for k in NUMBERS):
        return False
    if state["health"] > 100 or state["chance"] > 100:
        return False
    if not all(isinstance(state[k], str) and len(state[k]) <= 64 and
               not re.search(r"[{}\[\]\x00-\x1f]", state[k]) for k in TEXT):
        return False
    for key in ("skills", "awakened", "offer", "worn"):
        values = state[key]
        choices = items if key == "worn" else skills
        if not isinstance(values, list) or len(values) > len(choices) or not all(isinstance(v, str) and v in choices for v in values):
            return False
    for key, allowed, cap in (("bag", items, 100000), ("trust", friends, 100)):
        if not isinstance(state[key], dict) or not all(k in allowed and type(v) is int and 0 <= v <= cap for k,v in state[key].items()):
            return False
    return True


# Per-process only. Keep credentials out of saves and rollback.
class Connection:
    def __init__(self):
        self.clear()

    def clear(self):
        self.token = None
        self.remote = None
        self.revision = 0

    def request(self, fetch, url, code=None, upload=None):
        headers = {}
        if code is not None:
            self.clear()
            route, payload = "pair", {"code": code.strip().lower()}
        else:
            headers["Authorization"] = "Bearer " + self.token
            route = "save"
            payload = {"data": upload, "rev": self.revision} if upload is not None else None
        result = fetch(url + "/api/failoria/" + route, json=payload, headers=headers, result="json", timeout=12)
        self.revision = result["rev"]
        self.remote = result["data"]
        if code is not None:
            self.token = result["token"]
        return not result.get("conflict", False)


connection = Connection()
