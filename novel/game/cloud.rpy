# The public origin is supplied by the build. Without it the game stays offline.
init python:
    import cloudsave
    import json

    def portal_origin():
        if not renpy.loadable("portal-url.txt"):
            return None
        with renpy.file("portal-url.txt") as source:
            return cloudsave.origin(source.read().decode("utf-8"))

    def record_checkpoint(label, abnormal):
        if label in cloudsave.QUESTS:
            persistent.failoria_checkpoint = cloudsave.snapshot(store, label)
            renpy.save_persistent()

    def local_checkpoint():
        return json.loads(persistent.failoria_checkpoint) if persistent.failoria_checkpoint else None

    def safe_checkpoint(data):
        return cloudsave.valid(data, SKILLS, ITEMS, FRIENDS)

    def read_cloud():
        try:
            if cloudsave.connection.token:
                cloudsave.connection.request(renpy.fetch, portal_url)
            else:
                code = renpy.input(_("Одноразовий код із сайту"), length=12, allow="0123456789abcdefABCDEF").strip()
                if len(code) != 12:
                    return False
                cloudsave.connection.request(renpy.fetch, portal_url, code=code)
            return True
        except (renpy.FetchError, ValueError, KeyError, TypeError):
            cloudsave.connection.clear()
            return False

    def push_checkpoint():
        try:
            return cloudsave.connection.request(renpy.fetch, portal_url, upload=local_checkpoint())
        except (renpy.FetchError, ValueError, KeyError, TypeError):
            cloudsave.connection.clear()
            return None

    def disconnect_cloud():
        try:
            renpy.fetch(portal_url + "/api/failoria/disconnect", json={}, timeout=5,
                        headers={"Authorization": "Bearer " + cloudsave.connection.token})
        except renpy.FetchError:
            pass
        finally:
            cloudsave.connection.clear()

define portal_url = portal_origin()
define config.label_callbacks += [record_checkpoint]

screen cloud_intro():
    modal True
    zorder 100
    key "game_menu" action Hide("cloud_intro")
    add Solid("#05091ec9")
    frame:
        align (0.5, 0.5)
        xsize 1010
        padding (50, 40)
        background "#101535"
        vbox:
            spacing 22
            fixed:
                ysize 80
                text _("Хмарні збереження") style "title_label" size 54
                use title_close("cloud_intro")
            text _("Увійдіть через Google на сайті, натисніть «Під’єднати гру» й введіть код тут. Код діє три хвилини.") style "title_minor"
            text _("Зберігається початок останнього завдання. Локальні слоти не зміняться.") style "title_minor" color "#d1c6f5"
            textbutton _("Увійти через Google") style "title_action" text_style "title_label" action OpenURL(portal_url)
            textbutton _("Ввести код") style "title_action" text_style "title_label" action [Hide("cloud_intro"), Start("cloud_link")]

screen cloud_choice():
    modal True
    add Solid("#05091ebf")
    $ local = local_checkpoint()
    $ remote = cloudsave.connection.remote
    frame:
        align (0.5, 0.5)
        xsize 1100
        padding (50, 40)
        background "#101535"
        vbox:
            spacing 18
            fixed:
                ysize 80
                text _("Хмарні збереження") style "title_label" size 54
                button:
                    style "title_action"
                    xysize (80, 80)
                    xalign 1.0
                    action Return("back")
                    alt _("Закрити")
                    add "gui/title/close.svg" align (0.5, 0.5)
            if local and remote and local != remote:
                text _("Прогрес відрізняється. Оберіть, яку версію залишити.") style "title_minor" color "#ffda93"
            for caption, data in ((_("На пристрої"), local), (_("У хмарі"), remote)):
                text caption style "title_label"
                if data is None:
                    text _("Ще немає збереження") style "title_minor"
                elif safe_checkpoint(data):
                    $ player_name = data["state"]["hero"]
                    $ task_number = data["quest"]
                    $ experience = data["state"]["xp"]
                    text _("[player_name] · Завдання [task_number] · [experience] XP") style "title_minor"
                else:
                    text _("Несумісне збереження") style "title_minor"
            if safe_checkpoint(local) and local != remote:
                textbutton _("Записати в хмару") style "title_action" text_style "title_label" action Return("upload")
            if safe_checkpoint(remote):
                textbutton _("Продовжити з хмари") style "title_action" text_style "title_label" action Return("restore")
            textbutton _("Від’єднати пристрій") style "title_action" text_style "title_minor" action Return("logout")
    key "game_menu" action Return("back")

label cloud_link:
    scene expression gui.main_menu_background
    $ renpy.block_rollback()
    if not read_cloud():
        "Не вдалося під’єднатися. Перевірте мережу та отримайте новий код."
        return
    while True:
        call screen cloud_choice
        if _return == "upload":
            $ cloud_ok = push_checkpoint()
            if cloud_ok is None:
                "Немає зв’язку. Локальне збереження залишилося на пристрої."
                return
            elif not cloud_ok:
                "На іншому пристрої змінився прогрес. Перевірте обидві версії."
            else:
                "Збережено в хмарі."
        elif _return == "restore":
            python:
                checkpoint = cloudsave.connection.remote
                if safe_checkpoint(checkpoint):
                    for field in cloudsave.FIELDS:
                        value = checkpoint["state"][field]
                        setattr(store, field, list(value) if isinstance(value, list) else dict(value) if isinstance(value, dict) else value)
                    quest = checkpoint["quest"] - 1
                    hud_on = True
                    renpy.block_rollback()
                    renpy.jump(cloudsave.QUESTS[quest])
            return
        elif _return == "logout":
            $ disconnect_cloud()
            return
        else:
            return
