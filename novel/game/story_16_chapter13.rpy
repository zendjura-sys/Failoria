# Файл зроблено з story/16-chapter13.txt. Правки — лише там.

# Розділ 13 за сценарієм власника, припасований до нашої історії.
# Лінн — доросла найманка (21), з нею є романтика. Полоа — її напарник.
# Нитки сюжету: Роїс служить Шостому Генералу й шукає ключі; на печатці в його кишені — око Сейна.

define grigit_queen = Character(_("Королева Григіта"), image="queen", color="#f0b8d8")
define hunkel = Character(_("Принц Хюнкель"), image="hunkel", color="#ffd9a0")
define linn = Character(_("Лінн"), image="linn", color="#ffc98a")
define poloa = Character(_("Полоа"), image="poloa", color="#b8c8e0")
define rois = Character(_("Роїс"), image="rois", color="#b0e8a0")
default boulder = ""       # як зупинили валун: palm, stew
default heart_linn = False


label chapter_thirteen:
    $ hud_on = False
    window hide
    play music capital_theme fadein 1.5
    call chapter(_("Розділ 13"), _("Королева плаче першою"), "bg grigit_palace", "page", _("гучний принц, фіолетове рагу й третій генерал за три дні"))
    $ hud_on = True
    $ quick_menu = True
    $ health = MAX_HEALTH
    scene bg grigit_palace with turn("page")
    call quest_open(39)
    show queen proud at center
    show toru scared at right
    with dissolve
    "Палац Григіта. Трон, килим, сто гвардійців. Королева велична, як гора. Ви кланяєтеся. Тору кланяється так низько, що губить ложку."
    play sound door
    show hunkel rage at left with moveinleft
    hunkel rage "МАМО! Це ВОНИ! Вони врятували Анну! Дай їм усе! Дай їм корону! Дай їм МОЮ корону!"
    grigit_queen angry "Хюнкелю. Ми це обговорювали. Корону не роздаємо. І двері відчиняємо рукою."
    show hunkel shy
    "Принц червоніє. Усі в палаці знають, чому він тричі на день питає про здоров’я Анни. Крім Анни."
    menu:
        "Королева чекає, що ви скажете. Її рука міцно тримає підлокітник. Надто міцно."
        "«Ваша Величносте, ви теж три доби не спали через Анну?»":
            show queen cry
            grigit_queen cry "Я… НЕ ПЛАЧУ! Це велич! Вона іноді тече!"
            "Сто гвардійців дружно дивляться в стелю. Двоє шморгають."
            $ bond("frau", 5)
        "«Корона не потрібна. А от ложку б ми підняли»":
            show queen laugh
            grigit_queen laugh "Ложку! За двадцять років — перші, хто просить своє, а не моє!"
            $ bond("toru", 10)
    show queen determined
    grigit_queen determined "Тоді слухайте. Перевал до Грейфілда закрив некромант Роїс. Третій Генерал демонів. Мої полки туди йдуть, а звідти… теж ідуть. Але вже за нього."
    hide hunkel
    show linn joy at left with moveinleft
    linn joy "А ми — ваш ескорт, ня! Лінн, ранг S! А це Полоа. Він теж радий. Просто обличчям не вміє."
    hide queen
    show poloa calm at center behind linn with dissolve
    poloa calm "Радий."
    call quest_close(39)
    jump purple_stew


label purple_stew:
    play music road_theme fadein 1.5
    play ambience campfire fadein 1.0
    scene bg camp_forest with turn("clock")
    call quest_open(40)
    show linn scared at left
    show kaede joy at center behind linn
    show toru calm at right
    with dissolve
    "Привал під перевалом. Каеде знімає кришку. Рагу фіолетове. Воно побулькує й, здається, щось наспівує."
    linn scared "Полоа. Я бачила двадцять чотири отрути, ня. Дев’ятнадцять були схожі на це."
    "Полоа мовчки знімає шолом. Так роблять перед боєм, якого не переживуть. Куштує. Завмирає."
    show poloa shock at left
    hide linn
    poloa cry "…Бабусю."
    hide poloa
    show linn shock at left
    linn shock "Він говорить друге слово за тиждень! Дай сюди, ня! …ДОБАВКИ!"
    show kaede grateful
    $ bond("kaede", 10)
    stop ambience fadeout 1.0
    play music danger fadein 0.6
    scene bg grey_pass with turn("page")
    show linn angry at left
    show toru calm at right
    with dissolve
    play sound rubble
    with vpunch
    "Ранок. Гірська стежка завширшки в одну козу. Згори щось гуде. Валун. Завбільшки з пекарню. Ти ще тримаєш казанок із рагу."
    window hide
    $ tries = 0
    label .boulder:
        call screen grab(1.3 + 0.3 * tries, 0.1 + 0.05 * tries, "images/skill/fist.png", _("Валун котиться! Підстав долоню в золотому полі!"), _("Стій!"))
        if not _return and tries < 2 and not late:
            $ tries += 1
            play sound rubble
            with hpunch
            "Валун підстрибує на уступі й летить далі. Тобто ближче."
            jump .boulder
    if _return:
        $ boulder = "palm"
        play sound hit
        with hpunch
        "Плесь. Долоня. Валун зупиняється, думає й котиться назад угору. Йому ніяково."
        show linn shock
        linn shock "Ти його… ВІДМАХНУВ. Як муху. Ня. Я забула, як закінчуються слова, ня."
        $ bond("linn", 15)
    else:
        $ boulder = "stew"
        play sound crash
        with vpunch
        "Запізно. Тору ловить валун плечем, і той розсипається на гравій. Увесь гравій падає в казанок. Рагу ображено замовкає."
        if near("toru", 71):
            show toru laugh
            toru laugh "Нічого! Тепер воно хрумке! Полоа, будеш?"
            "Полоа їсть. Хрумтить. Просить добавки й каменів. Лінн сміється так, що сповзає стіною."
        else:
            show linn gloomy
            linn angry "Герой, який думає довше, ніж каміння котиться. Попереду піду я, ня. А казанок несеш ти."
    jump rois_pass


label rois_pass:
    play ambience wind fadein 1.0
    play music dungeon_theme fadein 1.0
    scene bg grey_pass with turn("flame")
    show rois smug at left
    show linn angry at center behind rois
    show toru angry at right
    with dissolve
    play sound bones
    "Перевал. Сірий туман, і в ньому хтось вишикувався рівними рядами. Дуже рівними. Дуже тихими. Перед ними — сивий пан із зеленим вогником замість ліхтаря."
    rois smug "Ласкаво прошу до мого полку. Платні немає. Відпусток немає. Зате ніхто ще не звільнявся."
    kaede sorrow "Хазяїне… вони втомлені. Я чую. Вони дуже хочуть додому."
    me determined "Тоді зараз будуть звільнення. Масові."
    label .graves:
        scene bg grey_pass
        window hide
        call battle("rois", ["toru angry", "kaede angry"], "again_rois")
    play music friends_theme fadein 1.0
    play sound name_glow
    with Fade(0.2, 0.4, 1.0, color="#e8ffe0")
    scene bg grey_pass
    show rois shock at left
    show toru calm at right
    with dissolve
    if owns("shield"):
        "Його найтемніше прокляття вдаряє у твій щит, каже «перепрошую» й повертається до господаря. Роїс сидить у пилюці. Полк стоїть. І вперше за довгий час дихає вільно."
    else:
        "Тору ловить його найтемніше прокляття двома пальцями й чемно повертає. Роїс сидить у пилюці. Полк стоїть. І вперше за довгий час дихає вільно."
    play sound bell
    "Каеде кланяється рядам. Один за одним солдати віддають честь і тихо стають світлом. Останній лишає на камені ґудзик. На пам’ять."
    rois sorrow "Три століття кар’єри… Шостий мене звільнить. Він казав: «Ключі самі прийдуть». Не казав, що вони б’ються!"
    me shock "Які ще ключі? …Тору, чому він дивиться на Розуке?"
    hide rois
    play sound snap
    "Але Роїс уже розсипається зеленими іскрами. На камені лишається його печатка. На ній око. Рожеве. Ви таке вже бачили."
    toru thoughtful "Око Сейна… робили демони? Тоді він сам не знає, кому служить."
    jump linn_promise


label again_rois:
    scene bg hall with turn("flame")
    show elia scared with dissolve
    elia scared "Він уже писав на тебе військовий квиток! Я ледве вихопила!"
    elia proud "Зелений вогонь росте — збивай навичкою або вбік! Гасне — бий! І не соромся бити тих, хто хоче додому! Перемотую!"
    scene bg grey_pass with turn("portal")
    return


label linn_promise:
    play music evening_theme fadein 2.0
    play ambience night fadein 1.0
    scene bg camp_forest with Dissolve(1.0)
    show linn thoughtful at center with dissolve
    "Вечір. Полоа спить сидячи. Лінн не спить. Очі в неї світяться, як два ліхтарики, і обидва дивляться на тебе."
    linn thoughtful "Мені двадцять один, і з них десять я рахую чужі рівні. Хто сильніший — за тим і йду, ня. А ти свій ховаєш. Навіщо?"
    menu:
        "Кінчик її хвоста постукує по колоді. Вона нервує. Ранг S нервує."
        "«Бо тоді дивляться на цифру. А ти сьогодні пішла вперед, не дочекавшись мого рівня»":
            show linn love
            linn shy "Це… ти помітив? Ніхто не помічає, коли я перша. Бачать лише, коли я голосна, ня."
            $ bond("linn", 20)
        "«Я не ховаю. Він просто не вміщується в рамку. Чесно. Показати?»":
            show linn shock
            "Вона дивиться. Довго. Потім дуже акуратно сідає рівніше й поправляє вуха."
            linn laugh "Я СПЕРЕЧАЛАСЯ З ЦИМ ПРО КАЗАНОК, НЯ!"
            $ bond("linn", 15)
    linn smile "Обіцяй, що покличеш мене на наступну справу. Не як ескорт. Як… просто поклич, ня."
    me smile "Обіцяю. Але рагу буде фіолетове."
    if not owns("sync"):
        call awaken("sync")
    else:
        call awaken("shield")
    call quest_close(40)
    jump mansion_key


label mansion_key:
    stop ambience fadeout 1.0
    play music capital_theme fadein 1.0
    scene bg grigit_palace with turn("page")
    call quest_open(41)
    show queen calm at center
    show linn proud at left
    show toru calm at right
    with dissolve
    "Три дні по тому. Королева п’є чай на троні. Чай — її єдина година спокою на тиждень."
    me relieved "Ми впоралися."
    grigit_queen calm "З підготовкою? Чудово. За місяць я надішлю вам…"
    linn proud "З генералом, ня."
    play sound glass
    with vpunch
    show queen shock
    "Чашка падає. За нею Королева. Трон лишається сам. Сто гвардійців не дихають: такого розділу в статуті немає."
    grigit_queen cry "Три… ДНІ?! Я три РОКИ писала цим родинам листи! Сама! Щовечора!"
    "Каеде обережно кладе їй у долоню ґудзик із перевалу. Королева стискає його. І тепер уже ніхто не дивиться в стелю."
    grigit_queen smile "Сьогодні напишу останнього листа. «Вони вдома». …Дякую. А тепер ваша черга мати дім."
    play sound chime
    $ take("keys")
    scene bg new_mansion with turn("portal")
    show toru shock at right
    show kaede shock at center behind toru
    show frau joy at floating(0.22, 0.34)
    with dissolve
    "Особняк. Двадцять вікон, сад, фонтан. Акуленя вже у фонтані. Воно каже «буль», і фонтан відповідає."
    toru confused "А котра кімната… для того, хто носить сумки?"
    menu:
        "Він питає серйозно. Він ніколи не мав кімнати з дверима."
        "«Найбільша. Із вікном на кухню»":
            show toru sorrow
            "Він заходить. Торкається дверей. Зачиняє. Відчиняє. Зачиняє. За дверима довго тихо, а потім хтось дуже голосно шморгає."
            $ bond("toru", 15)
        "«Тут немає такого. Тут є Тору. Обирай першим»":
            show toru smile
            toru smile "Тоді… поруч із вашими. Щоб було чути, як ви сваритеся."
            $ bond("toru", 15)
            $ bond("kaede", 5)
    if alusha_word == "scout":
        "У поштовій скриньці вже стримить стріла. До неї прив’язано записку: «Рівно посередині. Як і було задумано. Вітаю з домом. А.»"
    else:
        "У поштовій скриньці вже стримить стріла. До неї прив’язано булочку: «Ця на мене теж дивиться. Тепер дивіться ви. Вітаю з домом. А.»"
    call quest_close(41)
    window hide
    call screen chapter_card(_("Кінець розділу 13"))
    jump chapter_fourteen
