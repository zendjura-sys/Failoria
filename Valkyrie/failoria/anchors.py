"""Map VM positions to story identities without absolute command offsets."""
from collections import Counter
from hashlib import sha256
import json

# Only commands that can suspend the VM, plus the sites that push a return.
STOPS = set("say menu chapter chapter_card battle quest_close awaken name chase_goblin "
            "search pause grab inspect conflict alien_note skill_select sys_menu call".split())


def token(value):
    canonical = json.dumps(value, ensure_ascii=False, separators=(',', ':'), sort_keys=True)
    return sha256(canonical.encode()).hexdigest()[:24]


def positions(script, labels):
    starts = {pc: name for name, pc in labels.items()}
    keys = {}
    label = None
    for pc, op in enumerate(script, 1):
        label = starts.get(pc, label)
        kind = op[0]
        if kind not in STOPS:
            continue
        if kind == 'menu':
            # Branch destinations are rebuilt on load. Translations may change.
            titles = [row[0].split('¦')[0] for row in op[1]]
            if len(set(titles)) != len(titles):
                raise ValueError(f'Ambiguous menu at {label}')
            value = sorted(titles)
        elif kind == 'say':
            value = [op[1], op[3].split('¦')[0]]
        else:
            value = [v.split('¦')[0] if isinstance(v, str) else v for v in op[1:]]
        keys[pc] = token([label, kind, value])
    # A changed number of identical commands is ambiguous. Reject old IDs
    # rather than silently selecting a different occurrence.
    counts = Counter(keys.values())
    seen = Counter()
    for pc, key in keys.items():
        if counts[key] > 1:
            seen[key] += 1
            keys[pc] = f'{key}.{seen[key]}.{counts[key]}'
    return keys
