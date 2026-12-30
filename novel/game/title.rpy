# Головний екран Failoria. Перший запис журналу відповідає версії збірки.
define title_updates = (
    ("0.22", _("Новий вигляд Failoria"), (
        _("У головному меню тепер можна змінити мову й переглянути оновлення."),
        _("Каеде й Маріанна отримали дорожнє вбрання та 21 новий образ для сцен подорожі."),
        _("Додано 16 значків. Тепер кожен предмет у сумці має власне зображення."),
    )),
    ("0.21", _("Перша дія"), (
        _("Відкрито пролог і п’ять розділів із 24 завданнями трьома мовами."),
        _("У меню «Моди» можна додавати історії з ZIP-архівів."),
    )),
)

style title_label is text:
    font "fonts/ShoreTitle.ttf"
    size 49
    color "#fff5df"
    hover_color "#ffdb89"
    yalign 0.5

style title_minor is text:
    font "fonts/ShoreTextMedium.ttf"
    size 30
    color "#fff4dc"
    hover_color "#ffda93"
    selected_color "#ffda93"
    yalign 0.5

style title_action is button:
    background None
    hover_background Solid("#ffd99219")
    padding (0, 0)
    ysize 88

screen title_row(symbol, caption, do, version=False):
    button:
        id symbol
        style "title_action"
        xsize 490
        action do
        fixed:
            add ("gui/title/%s.svg" % symbol) xpos 30 yalign 0.5
            text caption style "title_label" xpos 98
            if version:
                text "v[config.version]" style "title_minor" color "#ffda93" size 27 xalign 0.97
            add "gui/title/line.svg" yalign 1.0

screen title_controls():
    add "gui/title/failoria.png" pos (76, 64) xysize (624, 208)
    $ resume = Continue(confirm=False)
    $ saved = resume.get_sensitive()
    vbox:
        pos (96, 324)
        spacing 5
        button:
            id "play"
            style "title_action"
            xysize (508, 104)
            background "gui/title/start.svg"
            hover_background Transform("gui/title/start.svg", matrixcolor=BrightnessMatrix(0.12))
            action (resume if saved else Start())
            text (_("Продовжити") if saved else _("Почати")) style "title_label" size 58 align (0.5, 0.5) color "#24183a" hover_color "#543474"
        null height 10
        if saved:
            use title_row("new", _("Нова гра"), Start())
        use title_row("load", _("Завантажити"), ShowMenu("load"))
        use title_row("mods", _("Моди"), ShowMenu("mods"))
        use title_row("settings", _("Налаштування"), ShowMenu("preferences"))
        use title_row("news", _("Що нового"), Show("title_news"), True)

    hbox:
        pos (100, 945)
        spacing 4
        button:
            id "language"
            style "title_action"
            xsize 244
            action Show("title_languages")
            hbox:
                align (0.5, 0.5)
                spacing 14
                add "gui/title/globe.svg" yalign 0.5
                text dict(LANGUAGES).get(_preferences.language, "English") style "title_minor"
        if portal_url:
            use title_icon("cloud", _("Хмарні збереження"), Start("cloud_link") if cloudsave.connection.token else Show("cloud_intro"))
        use title_icon("about", _("Про гру"), ShowMenu("about"))
        if renpy.variant("pc") or (renpy.variant("web") and not renpy.variant("mobile")):
            use title_icon("help", _("Довідка"), ShowMenu("help"))
        if renpy.variant("pc"):
            use title_icon("exit", _("Вийти"), Quit(confirm=True))

    $ tip = GetTooltip()
    if tip:
        text tip style "title_minor" pos (450, 930) anchor (0.5, 1.0) color "#ffda93"

screen title_icon(symbol, caption, do):
    button:
        id symbol
        style "title_action"
        xsize 88
        action do
        tooltip caption
        alt caption
        add ("gui/title/%s.svg" % symbol) align (0.5, 0.5)

screen title_languages():
    modal True
    zorder 100
    key "game_menu" action Hide("title_languages")
    button:
        style "empty"
        xfill True
        yfill True
        background "#06092280"
        action Hide("title_languages")
        alt _("Закрити")
    frame:
        pos (102, 940)
        yanchor 1.0
        xsize 482
        padding (24, 18)
        background "#101535"
        vbox:
            fixed:
                ysize 80
                text _("Мова") style "title_label" xpos 20
                use title_close("title_languages")
            for code, name in LANGUAGES:
                button:
                    style "title_action"
                    xfill True
                    id ("lang_" + (code or "ukrainian"))
                    action [Hide("title_languages"), Language(code)]
                    selected (_preferences.language == code)
                    fixed:
                        add "gui/title/line.svg" xsize 430
                        text name style "title_minor" xpos 20 size 36
                        if _preferences.language == code:
                            add "gui/title/globe.svg" xalign 0.94 yalign 0.5

screen title_close(panel):
    button:
        style "title_action"
        xysize (80, 80)
        xalign 1.0
        id "close_panel"
        action Hide(panel)
        alt _("Закрити")
        add "gui/title/close.svg" align (0.5, 0.5)

screen title_news():
    modal True
    zorder 100
    key "game_menu" action Hide("title_news")
    button:
        style "empty"
        xfill True
        yfill True
        background "#06092299"
        action Hide("title_news")
        alt _("Закрити")
    frame:
        align (0.5, 0.5)
        xysize (1160, 926)
        background "#101535"
        padding (70, 46)
        vbox:
            spacing 20
            fixed:
                ysize 80
                add "gui/title/news.svg" yalign 0.5
                text _("Що нового") style "title_label" size 66 xpos 68
                use title_close("title_news")
            add "gui/title/line.svg" xsize 1020
            viewport:
                scrollbars "vertical"
                vscrollbar_unscrollable "hide"
                draggable True
                mousewheel True
                pagekeys True
                ysize 690
                vbox:
                    xsize 952
                    spacing 36
                    for version, heading, notes in title_updates:
                        vbox:
                            spacing 15
                            hbox:
                                spacing 25
                                text "v[version]" style "title_minor" color "#ffda93"
                                text __(heading) style "title_label" color "#ffda93"
                            for note in notes:
                                hbox:
                                    spacing 20
                                    add Solid("#efc375") xysize (9, 9) ypos 16
                                    text __(note) font "fonts/ShoreText.ttf" size 34 color "#f0f1ff" xmaximum 916
