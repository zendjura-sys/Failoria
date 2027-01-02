# Вигляд: герої, чудовиська, мови.

define LANGUAGES = [(None, "Українська"), ("russian", "Русский"), ("english", "English")]

init python:
    def shore_language(locale, region):
        return {"uk": None, "ru": "russian", "be": "russian"}.get(locale, "english")

    renpy.music.register_channel("ambience", "music", loop=True, tight=True)

define config.locale_to_language_function = shore_language
define config.enable_language_autodetect = True

image menu_shade = Transform("gui/shade.png", xysize=(1920, 1080))
image game_menu_shade = Solid("#0c0826e6")

# Герой трохи дихає, інакше сцена мертва.
transform breathe:
    subpixel True
    yoffset 0
    ease 2.6 yoffset 5
    ease 2.6 yoffset 0
    repeat

transform left:
    xanchor 0.5 xpos 0.24 yalign 1.0
transform center:
    xanchor 0.5 xpos 0.5 yalign 1.0
transform right:
    xanchor 0.5 xpos 0.76 yalign 1.0

# Емоції: тіло одне, а обличчя з images/face/<герой>/<емоція>.webp лягає зверху. Вирізає їх tools/faces.py,
# він же друкує місце. Жест чи поворот голови — цілий малюнок images/pose/<герой>/<емоція>.webp.
# У сценарії емоція стоїть перед реплікою: elia sad "…". CALM — як зветься обличчя самого тіла.
define FACES_AT = {"elia": (360, 157), "toru": (394, 78), "kaede": (381, 278), "lisa": (404, 215), "nei": (398, 85), "soara": (389, 93), "merchant": (347, 76), "archivist": (322, 17), "fate": (322, 30), "mirel": (330, 40), "sylvie": (380, 60), "rhea": (360, 50), "guard": (330, 90), "healer": (400, 240), "sein": (365, 30), "demon": (360, 60), "flamira": (360, 60)}
define CALM = {"elia": "worried", "toru": "calm", "kaede": "worried", "lisa": "proud", "nei": "smile", "soara": "proud", "merchant": "worried", "archivist": "stern", "fate": "proud", "mirel": "smile", "sylvie": "stern", "rhea": "stern", "guard": "bored", "healer": "stern", "sein": "smile", "demon": "smile", "flamira": "smile"}
# Голова головного героя на кожному малюнку: ліво й верх квадрата 400 на 400.
define HERO_AT = {
    "smile": (295, 0), "angry": (290, 30), "confused": (255, 0), "gloomy": (285, 0), "indifferent": (330, 0), "joy": (310, 0),
    "laugh": (200, 0), "love": (240, 0), "proud": (285, 0), "rage": (295, 60), "sad": (265, 0), "scared": (235, 10),
    "shock": (425, 0), "shy": (275, 0), "sorrow": (250, 10), "thoughtful": (275, 0),
    "determined": (297, 0), "grateful": (278, 0), "relieved": (275, 0), "skeptical": (280, 0)}
define config.say_attribute_transition = Dissolve(0.18)

init python:
    def moods(name, folder):
        start = "images/%s/%s/" % (folder, name)
        return {path[len(start):-5]: path for path in renpy.list_files() if path.startswith(start)}

    def faces(name):
        body = "images/%s.webp" % name
        found = {CALM[name]: Image(body)}
        for mood, path in moods(name, "face").items():
            found[mood] = Fixed(body, Transform(path, pos=FACES_AT[name]), fit_first=True)
        return found

    # Є жест — на сцені він, а не саме обличчя.
    for name in FACES_AT:
        for mood, body in {**faces(name), **moods(name, "pose")}.items():
            renpy.image("%s %s" % (name, mood), At(body, breathe))

    # Чудовиська: images/<хто>.webp — злий, решта поз у images/pose/<хто>/. У сценарії: show slime scared.
    for name in ("dog", "dragon", "mimic", "slime", "goblin"):
        for mood, body in {"angry": "images/%s.webp" % name, **moods(name, "pose")}.items():
            renpy.image("%s %s" % (name, mood), At(body, breathe))

    # Фамільяри: images/<хто>.webp — спокійний, решта в images/pose/<хто>/. У сценарії: show dragonling joy.
    for name in ("dragonling", "foxfire", "owl", "spirit"):
        for mood, body in {"calm": "images/%s.webp" % name, **moods(name, "pose")}.items():
            renpy.image("%s %s" % (name, mood), At(body, breathe))

    def round_portrait(tag, mood, body, left, top):
        head = Transform(body, crop=(left, top, 400, 400), xysize=(236, 236))
        renpy.image("side %s %s" % (tag, mood), Fixed(AlphaMask(head, "gui/sys/medal_mask.png"), "gui/sys/medal.png", xysize=(236, 236)))

    # Один раз герой бачить себе: у дзеркалі перед балом.
    renpy.image("hero shy", "images/pose/hero_ball/shy.webp")

    # Портрет поруч із текстом, коли Елія говорить у думках.
    for mood, body in faces("elia").items():
        round_portrait("mind", mood, body, 290, 46)

    # Головний герой на сцені не стоїть: ми дивимося його очима. Його видно в портреті біля репліки.
    for mood, corner in HERO_AT.items():
        round_portrait("hero", mood, "images/hero.webp" if mood == "smile" else "images/pose/hero/%s.webp" % mood, *corner)

# Нові герої, місця й чудовиська розділів 2–5. Поки малюнка немає, на сцені схожий силует у своїй барві.
# Поклади images/<хто>.webp (та images/pose/<хто>/<емоція>.webp) чи images/bg <місце>.jpg — і він стане сам, без правок сценарію.
define NEWCOMERS = {
    "cook": ("merchant", "#f2c9a0", 1.0), "smith": ("guard", "#c7ccd6", 1.0),
    "marianna": ("mirel", "#ffc2d6", 1.0), "marianna_travel": ("marianna", None, 1.0), "urara": ("sylvie", "#b9a8f0", 1.0),
    "roan": ("merchant", "#b8d8b0", 1.0), "sebas": ("archivist", "#d5d8e0", 1.0), "tailor": ("healer", "#f0c4a4", 1.0), "jonathan": ("soara", "#ffb08a", 1.0),
    "king": ("archivist", "#ffe3a0", 1.0), "bandit": ("guard", "#d9b48a", 1.0), "elia_mini": ("elia", None, 0.36),
    "ant_queen": ("dragon", "#ff8a9a", 0.8), "ant": ("dog", "#ff9a8a", 1.0), "wolfrider": ("dog", "#b8d8a0", 1.0), "demon_soldier": ("demon", "#d0a0ff", 1.0), "panta": ("foxfire", "#ffffff", 0.8), "rozuke": ("dragonling", "#dfe8ff", 0.8), "ceratops": ("dragon", "#ffcf9a", 0.9),
    # Дія друга.
    "frau": ("elia_mini", "#c9f0a0", 1.0), "papau": ("elia_mini", "#a9c8ff", 1.0), "fairy_elder": ("elia_mini", "#f0d0a0", 1.0),
    "auctioneer": ("merchant", "#e6c0ff", 1.0), "noble_lady": ("sylvie", "#d9b0e8", 1.0), "balsea_king": ("king", "#d9a0a8", 1.0),
    "orc": ("minotaur", "#b8cf9a", 1.0), "bio_golem": ("golem", "#9fd0ff", 1.0), "demon_general": ("demon_soldier", "#c79aff", 1.0),
    "alusha": ("rhea", "#ffe08a", 1.0), "elf_elder": ("archivist", "#cfe8c0", 1.0), "scotchell": ("roan", None, 1.0), "orlos": ("guard", "#a8d0a0", 1.0),
    "anna": ("healer", "#f4e2c0", 1.0), "white_alligator": ("dragon", "#e8f4ff", 0.9), "sharkling": ("panta", "#a8d8ff", 0.7),
    "queen": ("marianna", "#f0b8d8", 1.0), "hunkel": ("sein", "#ffd9a0", 1.0), "linn": ("rhea", "#ffc98a", 1.0), "poloa": ("guard", "#b8c8e0", 1.0), "rois": ("archivist", "#b0e8a0", 1.0),
    "gargoyle": ("golem", "#d8c8a8", 1.0), "great_egg": ("slime", "#8fb8ff", 1.0), "zombie": ("skeleton", "#b8d8b0", 1.0), "wagoner": ("merchant", "#c8b090", 1.0), "stranger": ("sylvie", "#a8e0e8", 1.0), "demon_captain": ("demon_soldier", "#c79aff", 1.0)}
define NEW_MOODS = ("relieved", "skeptical", "grateful", "smile", "calm", "joy", "laugh", "angry", "rage", "shock", "scared", "sad", "sorrow", "shy", "love", "proud", "thoughtful", "confused", "determined", "gloomy", "tired", "cry", "smug", "sorry", "indifferent", "soap", "sneeze", "sleep", "sweet", "carry")
define PLACES = {
    "dungeon_upper": ("dungeon", "#ffd9b0"), "dungeon_camp": ("dungeon", "#ffc59a"), "dungeon_core": ("dungeon", "#b8ddff"), "crater": ("road", "#4a5a96"), "crater_day": ("gate", "#ffffff"), "atelier": ("pharmacy", "#ffd9d0"),
    "mountain_road": ("road", "#ffffff"), "roan_house": ("meadow", "#ffe9c8"), "guest_room": ("mansion", "#d8ddff"), "einark": ("market", "#ffe8c8"), "einark_pit": ("market", "#a89a94"),
    "ruins": ("dungeon", "#a8e0e8"), "ruins_bridge": ("dungeon", "#8fb4ff"), "demon_hall": ("dungeon", "#ff9a9a"),
    "mushroom_hall": ("dungeon", "#d8a0ff"), "treasury": ("temple_hall", "#d8f0ff"), "roan_office": ("mansion", "#ffffff"), "dining": ("tavern inside", "#ffffff"),
    "camp_forest": ("road", "#ffd2a8"), "capital_gate": ("gate", "#d8e6ff"), "rockbell_office": ("guild", "#ffe8d0"), "ant_forest": ("road", "#7c88a4"), "ant_nest": ("dungeon", "#ffb85c"), "throne": ("temple_hall", "#ffe3a0"),
    # Картини на весь екран: поклади images/bg cg_….jpg — і вона стане сама, без героїв поверх. Доти видно місце й героя.
    "cg_date_mia_1": ("guild", "#ffffff"), "cg_date_mia_2": ("meadow", "#ffffff"), "cg_date_flamira_1": ("market", "#ffffff"), "cg_date_flamira_2": ("mountains", "#ffffff"),
    "cg_date_elia_1": ("luntatta", "#ffffff"), "cg_date_elia_2": ("hall", "#ffffff"), "cg_date_marianna_1": ("meadow", "#ffffff"), "cg_date_marianna_2": ("capital_gate_night", "#ffffff"),
    "cg_date_urara_1": ("guest_room", "#ffffff"), "cg_date_urara_2": ("market", "#ffffff"), "cg_dance_party": ("ballroom", "#ffffff"), "cg_dance_mia": ("ballroom", "#ffffff"),
    "cg_dance_marianna": ("ballroom", "#ffffff"), "cg_dance_urara": ("ballroom", "#ffffff"), "cg_dance_flamira": ("ballroom", "#ffffff"), "cg_dance_elia": ("hall", "#ffffff"),
    "cg_kiss_mia": ("capital_gate_night", "#ffffff"), "cg_kiss_marianna": ("capital_gate_night", "#ffffff"), "cg_kiss_urara": ("ballroom", "#ffffff"), "cg_kiss_flamira": ("capital_gate_night", "#ffffff"),
    "cg_kiss_elia": ("hall", "#ffffff"),
    "auction_outside": ("capital_gate_night", "#ffffff"), "grigit_forest": ("camp_forest", "#d0ffd8"), "fairy_village": ("meadow", "#c8ffd8"), "fairy_feast": ("camp_forest", "#8fa8e8"),
    "golem_ruins": ("ruins", "#ffffff"), "northstar_fire": ("gate", "#ff9a70"),
    "pattang": ("market", "#ffe8c8"), "elf_village": ("meadow", "#d0ffd8"), "elf_feast": ("camp_forest", "#8fa0d8"), "white_tower": ("gate", "#f0f4ff"),
    "grey_pass": ("mountain_road", "#b8c0d0"), "new_mansion": ("mansion", "#ffffff"), "lake_day": ("meadow", "#d8f4ff"), "lake_sunset": ("meadow", "#ffb89a"),
    "greyfield_gate": ("gate", "#d8dce8"), "lavan": ("capital_gate", "#c8ccd8")}

init python:
    for name, (body, tint, zoom) in NEWCOMERS.items():
        own = "images/%s.webp" % name
        poses = moods(name, "pose")
        for mood in NEW_MOODS:
            if renpy.loadable(own):
                picture = Image(poses.get(mood, own))
            else:
                picture = Image(moods(body, "pose").get(mood, "images/%s.webp" % body))
                if tint:
                    picture = Transform(picture, matrixcolor=ColorizeMatrix("#1d1236", tint))
                if zoom != 1.0:
                    picture = Transform(picture, zoom=zoom)
            renpy.image("%s %s" % (name, mood), At(picture, breathe))

    # Каеде змінює одяг у кравчині, Маріанна — перед руїнами та на проводах.
    for name, new, flag in (("kaede", "kaede_travel", "travel"), ("marianna", "marianna_travel", "trousers")):
        if renpy.loadable("images/%s.webp" % new):
            poses = moods(new, "pose")
            for mood in {*NEW_MOODS, *moods(name, "pose"), *poses, CALM.get(name, "smile")}:
                old = moods(name, "pose").get(mood, "images/%s.webp" % name)
                renpy.image("%s %s" % (name, mood), At(ConditionSwitch(flag, poses.get(mood, "images/%s.webp" % new), "True", old), breathe))

    for name, (body, tint) in PLACES.items():
        if not renpy.loadable("images/bg %s.jpg" % name):
            renpy.image("bg " + name, Transform("images/bg %s.jpg" % body, matrixcolor=TintMatrix(tint)))

default travel = False
default trousers = False

# Маленькі гості (Панта, Розуке, міні-Елія) висять у повітрі.
transform floating(x=0.5, y=0.34):
    subpixel True
    anchor (0.5, 0.5) pos (x, y)
    block:
        ease 1.3 yoffset 16
        ease 1.3 yoffset 0
        repeat

# Звірі стоять на підлозі, трохи вище за поле тексту. turned=-1 — мордою ліворуч.
transform beast(x=0.3, size=0.6, turned=1):
    subpixel True
    anchor (0.5, 1.0) pos (x, 0.715) zoom size xzoom turned

# Низенькі стоять вище, інакше їх ховає поле тексту.
transform short:
    xalign 0.5 yalign 1.0 yoffset -400
